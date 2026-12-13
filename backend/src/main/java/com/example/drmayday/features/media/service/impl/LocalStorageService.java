package com.example.drmayday.features.media.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.features.media.config.StorageProperties;
import com.example.drmayday.features.media.service.StorageService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

@Service
@ConditionalOnProperty(prefix = "app.storage", name = "provider", havingValue = "local", matchIfMissing = true)
public class LocalStorageService implements StorageService {

    private static final Logger log = LoggerFactory.getLogger(LocalStorageService.class);
    private final Path rootLocation;
    /** Path of LocalFileController's download endpoint, relative to the public base URL. */
    static final String DOWNLOAD_PATH = "/api/v1/files/attachments/";
    private static final String FALLBACK_BASE_URL = "http://localhost:8080";

    private final String urlPrefix;
    private final LocalFileUrlSigner urlSigner;
    private final String publicBaseUrl;

    public LocalStorageService(StorageProperties storageProperties, LocalFileUrlSigner urlSigner) {
        this.rootLocation = Paths.get(storageProperties.uploadDir()).toAbsolutePath().normalize();
        this.urlPrefix = stripTrailingSlash(storageProperties.urlPrefix());
        this.urlSigner = urlSigner;
        String publicBaseUrl = storageProperties.local().publicBaseUrl();
        this.publicBaseUrl = publicBaseUrl == null ? "" : stripTrailingSlash(publicBaseUrl.trim());
        try {
            Files.createDirectories(this.rootLocation);
        } catch (IOException e) {
            log.warn("Could not initialize storage directory {}: {}", this.rootLocation, e.getMessage());
        }
    }

    @Override
    public StoredFile store(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.IMAGE_FILE_REQUIRED, "Tệp hình ảnh là bắt buộc");
        }

        String sanitizedName = StoredFileMetadata.sanitizeFilename(file.getOriginalFilename());
        String extension = StoredFileMetadata.extension(sanitizedName, file.getContentType());

        String storedFileName = UUID.randomUUID() + (extension.isEmpty() ? "" : "." + extension);
        String relativeStoragePath = "attachments/" + storedFileName;
        String generatedUrl = urlPrefix + "/" + storedFileName;

        Path destinationFile = this.rootLocation.resolve(storedFileName).normalize();
        if (!destinationFile.startsWith(this.rootLocation)) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Tên tệp không hợp lệ");
        }

        try {
            Files.createDirectories(this.rootLocation);
            try (InputStream inputStream = file.getInputStream()) {
                Files.copy(inputStream, destinationFile, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            log.error("Failed to store file {}: {}", destinationFile, e.getMessage(), e);
            throw new AppException(ErrorCode.UPLOAD_FILE_FAILED, "Không thể lưu tệp lên hệ thống lưu trữ");
        }

        String contentType = file.getContentType();
        String format = StoredFileMetadata.format(extension, contentType);
        String mediaType = StoredFileMetadata.mediaType(contentType, extension);

        return new StoredFile(sanitizedName, relativeStoragePath, generatedUrl, format, mediaType, file.getSize());
    }

    @Override
    public void delete(String storagePath) {
        if (storagePath == null || storagePath.isBlank()) {
            return;
        }
        try {
            Path fileNamePath = Paths.get(storagePath).getFileName();
            if (fileNamePath == null) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Đường dẫn lưu trữ tệp không hợp lệ");
            }
            Path target = this.rootLocation.resolve(fileNamePath.toString()).normalize();
            if (!target.startsWith(this.rootLocation)) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Đường dẫn lưu trữ tệp không hợp lệ");
            }
            Files.deleteIfExists(target);
        } catch (IOException | InvalidPathException e) {
            log.error("Failed to delete physical file {}: {}", storagePath, e.getMessage(), e);
            throw new AppException(ErrorCode.INTERNAL_SERVER_ERROR, "Không thể xóa tệp khỏi hệ thống lưu trữ");
        }
    }

    /**
     * Local files are not reachable through the stored URL, so clients get a link to LocalFileController signed with
     * {@link LocalFileUrlSigner} (valid for {@code app.storage.local.signed-url-expiry-minutes}).
     * The host is {@code app.storage.local.public-base-url}, or the host of the current request when that is blank.
     */
    @Override
    public String accessUrl(String storagePath, String storedUrl) {
        String fileName = fileNameOf(storagePath);
        if (fileName == null) {
            return storedUrl;
        }
        return baseUrl() + DOWNLOAD_PATH + fileName + "?" + urlSigner.signQuery(fileName);
    }

    /**
     * Resolves a file for a signed download link.
     *
     * @throws AppException FILE_URL_SIGNATURE_INVALID when the link is forged or expired,
     *                      ATTACHMENT_NOT_FOUND when the file is no longer on disk
     */
    public Path loadForDownload(String fileName, String expires, String signature) {
        if (!urlSigner.isValid(fileName, expires, signature)) {
            throw new AppException(ErrorCode.FILE_URL_SIGNATURE_INVALID);
        }
        Path target = this.rootLocation.resolve(fileName).normalize();
        if (!target.startsWith(this.rootLocation) || !target.getParent().equals(this.rootLocation)
                || !Files.isRegularFile(target)) {
            throw new AppException(ErrorCode.ATTACHMENT_NOT_FOUND);
        }
        return target;
    }

    private static String fileNameOf(String storagePath) {
        if (storagePath == null || storagePath.isBlank()) {
            return null;
        }
        try {
            Path fileName = Paths.get(storagePath).getFileName();
            return fileName == null ? null : fileName.toString();
        } catch (InvalidPathException ex) {
            return null;
        }
    }

    private String baseUrl() {
        if (!publicBaseUrl.isEmpty()) {
            return publicBaseUrl;
        }
        if (RequestContextHolder.getRequestAttributes() != null) {
            return stripTrailingSlash(ServletUriComponentsBuilder.fromCurrentContextPath().toUriString());
        }
        return FALLBACK_BASE_URL;
    }

    private static String stripTrailingSlash(String value) {
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }

}
