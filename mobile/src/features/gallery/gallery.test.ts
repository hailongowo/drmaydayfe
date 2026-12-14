import {
  bindPhotoUrls,
  decodeAttachmentList,
  MAX_IMAGE_BYTES,
  validateComparisonPair,
  validateEpisodeName,
  validateImageAsset,
  validateLocationName,
} from './gallery';

describe('gallery & capture (P626-P629)', () => {
  test('binds signed URLs only for matching record attachments and drops orphaned photos', () => {
    const attachments = decodeAttachmentList(10)([
      { attachment_id: 1, record_id: 10, file_url: 'http://10.0.2.2:9000/drmayday/a.jpg?sig=1' },
    ]);
    const bound = bindPhotoUrls(
      [
        { photoId: 100, attachmentId: 1, episodeId: 5, locationId: 7, capturedAt: '2026-12-10T08:00:00+07:00', progressionStage: null },
        { photoId: 101, attachmentId: 2, episodeId: 5, locationId: 7, capturedAt: '2026-12-11T08:00:00+07:00', progressionStage: null },
      ],
      attachments,
    );
    expect(bound).toHaveLength(1);
    expect(bound[0].fileUrl).toContain('a.jpg');
  });

  test('comparison rejects different locations or missing timestamps and orders before/after', () => {
    const p1 = { photoId: 1, attachmentId: 1, episodeId: 5, locationId: 7, capturedAt: '2026-12-12T10:00:00+07:00', progressionStage: null };
    const p2 = { photoId: 2, attachmentId: 2, episodeId: 5, locationId: 7, capturedAt: '2026-12-10T10:00:00+07:00', progressionStage: null };
    const pOtherLoc = { ...p2, photoId: 3, locationId: 8 };
    const pNoTime = { ...p2, photoId: 4, capturedAt: null };

    expect(validateComparisonPair(p1, pOtherLoc).valid).toBe(false);
    expect(validateComparisonPair(p1, pNoTime).valid).toBe(false);
    const ok = validateComparisonPair(p1, p2);
    expect(ok.valid).toBe(true);
    if (ok.valid) {
      expect(ok.before.photoId).toBe(2);
      expect(ok.after.photoId).toBe(1);
    }
  });

  test('validates episode/location names and image size/mime limits', () => {
    expect(validateEpisodeName('   ', 10).valid).toBe(false);
    expect(validateEpisodeName('Đợt tháng 12', 10).valid).toBe(true);
    expect(validateLocationName('   ', 5).valid).toBe(false);
    expect(validateLocationName('Cẳng tay trái', 5).valid).toBe(true);

    expect(validateImageAsset({ mimeType: 'application/pdf', fileSize: 1024 }).valid).toBe(false);
    expect(validateImageAsset({ mimeType: 'image/jpeg', fileSize: MAX_IMAGE_BYTES + 1 }).valid).toBe(false);
    expect(validateImageAsset({ mimeType: 'image/jpeg', fileSize: 1024 }).valid).toBe(true);
  });
});
