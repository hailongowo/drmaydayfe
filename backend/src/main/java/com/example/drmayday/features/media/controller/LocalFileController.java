package com.example.drmayday.features.media.controller;

import com.example.drmayday.features.media.service.impl.LocalStorageService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.file.Path;

/**
 * MEDIA_DOWNLOAD_LOCAL_FILE - Serves attachments kept on the local disk (STORAGE_PROVIDER=local) through the signed
 * {@code file_url} returned by MEDIA_CREATE_ATTACHMENT / MEDIA_GET_ATTACHMENTS. No JWT: the HMAC signature and
 * expiry in the link are the authorization, like a MinIO presigned URL.
 */
@RestController
@RequestMapping("/api/v1/files")
@ConditionalOnProperty(prefix = "app.storage", name = "provider", havingValue = "local", matchIfMissing = true)
public class LocalFileController {

    private final LocalStorageService localStorageService;

    public LocalFileController(LocalStorageService localStorageService) {
        this.localStorageService = localStorageService;
    }

    @GetMapping("/attachments/{file_name}")
    public ResponseEntity<FileSystemResource> download(
            @PathVariable("file_name") String fileName,
            @RequestParam(value = "expires", required = false) String expires,
            @RequestParam(value = "signature", required = false) String signature) {
        return inlineResponse(fileName, localStorageService.loadForDownload(fileName, expires, signature));
    }

    @GetMapping("/avatars/{file_name}")
    public ResponseEntity<FileSystemResource> downloadAvatar(
            @PathVariable("file_name") String fileName,
            @RequestParam(value = "expires", required = false) String expires,
            @RequestParam(value = "signature", required = false) String signature) {
        return inlineResponse(fileName, localStorageService.loadAvatarForDownload(fileName, expires, signature));
    }

    private static ResponseEntity<FileSystemResource> inlineResponse(String fileName, Path file) {
        MediaType contentType = MediaTypeFactory.getMediaType(fileName).orElse(MediaType.APPLICATION_OCTET_STREAM);
        return ResponseEntity.ok()
                .contentType(contentType)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(fileName).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .cacheControl(CacheControl.noStore())
                .body(new FileSystemResource(file));
    }
}
