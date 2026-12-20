package com.example.drmayday.features.media.service;

import org.springframework.web.multipart.MultipartFile;

/**
 * Abstraction for storing and removing physical attachment objects (e.g. MinIO/local disk).
 */
public interface StorageService {

    StoredFile store(MultipartFile file);

    default StoredFile store(MultipartFile file, String folder) {
        return store(file);
    }

    void delete(String storagePath);

    /**
     * URL a client can use right now to download the stored object. The default returns the URL saved at upload
     * time; providers with private storage (MinIO) return a short-lived presigned URL instead.
     *
     * @param storagePath object path saved at upload time (tep.duong_dan_luu_tru)
     * @param storedUrl   URL saved at upload time (tep.duong_dan_url)
     */
    default String accessUrl(String storagePath, String storedUrl) {
        return storedUrl;
    }

    record StoredFile(
            String sanitizedOriginalName,
            String storagePath,
            String url,
            String format,
            String mediaType,
            long size
    ) {}
}
