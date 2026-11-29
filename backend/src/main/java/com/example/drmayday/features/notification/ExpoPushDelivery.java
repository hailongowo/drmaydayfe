package com.example.drmayday.features.notification;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Component
@EnableScheduling
@ConditionalOnProperty(name = "notifications.expo.enabled", havingValue = "true")
@RequiredArgsConstructor
public class ExpoPushDelivery {
    private final JdbcClient db;
    private final TransactionTemplate transactions;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
    @Value("${notifications.expo.access-token:}")
    private String accessToken;

    @Scheduled(fixedDelayString = "${notifications.expo.interval-ms:10000}")
    public void deliver() {
        for (int count = 0; count < 10; count++) {
            if (!Boolean.TRUE.equals(transactions.execute(status -> processOne()))) return;
        }
    }

    private boolean processOne() {
        var work = db.sql("""
                SELECT d.notice_id, d.binding_id, d.attempts, d.ticket_id, b.fcm_token, n.type, n.reference_id,
                       b.user_id = n.user_id AND a.trang_thai_hoat_dong
                        AND COALESCE(p.push_enabled, TRUE) AS allowed, COALESCE(p.sound_enabled, TRUE) AS sound
                FROM public.notification_delivery d
                JOIN public.notification_inbox n ON n.id = d.notice_id
                JOIN public.user_fcm_tokens b ON b.id = d.binding_id
                JOIN public.taikhoan a ON a.ma_tai_khoan = b.user_id
                LEFT JOIN public.notification_preference p ON p.user_id = b.user_id
                WHERE d.next_attempt_at <= CURRENT_TIMESTAMP
                ORDER BY d.next_attempt_at
                LIMIT 1 FOR UPDATE OF d SKIP LOCKED
                """).query((rs, row) -> new Delivery(rs.getLong("notice_id"), rs.getObject("binding_id", UUID.class),
                rs.getInt("attempts"), rs.getString("ticket_id"), rs.getString("fcm_token"), rs.getString("type"),
                rs.getString("reference_id"), rs.getBoolean("allowed"), rs.getBoolean("sound"))).optional();
        if (work.isEmpty()) return false;
        Delivery item = work.get();
        if (!item.allowed() || !(item.token().startsWith("ExpoPushToken[") || item.token().startsWith("ExponentPushToken["))) {
            finish(item);
        } else {
            try {
                if (item.ticket() == null) send(item);
                else receipt(item);
            } catch (java.io.IOException exception) {
                retry(item);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
        return true;
    }

    private void send(Delivery item) throws java.io.IOException, InterruptedException {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("to", item.token());
        payload.put("title", "DrMayDay");
        payload.put("body", "Ban co thong bao moi.");
        payload.put("channelId", item.sound() ? "drmayday" : "drmayday-silent");
        if (item.sound()) payload.put("sound", "default");
        payload.put("ttl", 3600);
        payload.put("data", Map.of("notification_id", item.notice().toString(), "type", item.type(),
                "reference_id", item.reference()));
        JsonNode response = call("send", payload);
        JsonNode ticket = response.path("data");
        String ticketId = ticket.path("id").asString("");
        if ("ok".equals(ticket.path("status").asString("")) && !ticketId.isBlank()) {
            db.sql("""
                    UPDATE public.notification_delivery SET ticket_id = ?, attempts = 0,
                        next_attempt_at = CURRENT_TIMESTAMP + INTERVAL '15 minutes'
                    WHERE notice_id = ? AND binding_id = ?
                    """).params(ticketId, item.notice(), item.binding()).update();
        } else {
            handleResult(item, ticket);
        }
    }

    private void receipt(Delivery item) throws java.io.IOException, InterruptedException {
        JsonNode response = call("getReceipts", Map.of("ids", List.of(item.ticket())));
        JsonNode receipt = response.path("data").path(item.ticket());
        if (receipt.isMissingNode()) retry(item);
        else if ("ok".equals(receipt.path("status").asString(""))) finish(item);
        else handleResult(item, receipt);
    }

    private void handleResult(Delivery item, JsonNode result) {
        switch (result.path("details").path("error").asString("")) {
            case "DeviceNotRegistered" -> db.sql("DELETE FROM public.user_fcm_tokens WHERE id = ? AND fcm_token = ?")
                    .params(item.binding(), item.token()).update();
            case "MessageTooBig", "MismatchSenderId", "InvalidCredentials", "InvalidRequest" -> finish(item);
            default -> retry(item);
        }
    }

    private JsonNode call(String method, Map<String, Object> data) throws java.io.IOException, InterruptedException {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("https://exp.host/--/api/v2/push/" + method))
                .timeout(Duration.ofSeconds(5)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(data)));
        if (accessToken != null && !accessToken.isBlank()) request.header("Authorization", "Bearer " + accessToken);
        var response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() >= 400) throw new java.io.IOException("Push provider status " + response.statusCode());
        try {
            return json.readTree(response.body());
        } catch (tools.jackson.core.JacksonException exception) {
            throw new java.io.IOException("Invalid push provider response", exception);
        }
    }

    private void retry(Delivery item) {
        if (item.attempts() >= 5) { finish(item); return; }
        int seconds = (item.ticket() == null ? 15 : 60) * (1 << item.attempts());
        db.sql("""
                UPDATE public.notification_delivery SET attempts = attempts + 1,
                    next_attempt_at = CURRENT_TIMESTAMP + make_interval(secs => ?)
                WHERE notice_id = ? AND binding_id = ?
                """).params(seconds, item.notice(), item.binding()).update();
    }

    private void finish(Delivery item) {
        db.sql("DELETE FROM public.notification_delivery WHERE notice_id = ? AND binding_id = ?")
                .params(item.notice(), item.binding()).update();
    }

    private record Delivery(Long notice, UUID binding, int attempts, String ticket, String token, String type,
                            String reference, boolean allowed, boolean sound) {}
}
