import { bodyLocationName, parseBodyLocation, regionLabels } from './bodyRegions';
import {
  bindPhotoUrls,
  decodeAttachmentList,
  findFirstAndLatestPhotos,
  hasDuplicateBodyLocation,
  MAX_IMAGE_BYTES,
  progressionStageLabel,
  validateComparisonPair,
  validateEpisodeDraft,
  validateEpisodeName,
  validateImageAsset,
  validateLocationName,
} from './gallery';

describe('gallery & capture (P626-P629)', () => {
  test('binds signed URLs only for matching record attachments and drops orphaned photos', () => {
    const attachments = decodeAttachmentList(10)([
      {
        attachment_id: 1,
        record_id: 10,
        file_url: 'http://10.0.2.2:9000/drmayday/a.jpg?sig=1',
        file_description: 'Ảnh nổi sẩn cánh tay',
      },
    ]);
    expect(attachments[0].description).toBe('Ảnh nổi sẩn cánh tay');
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

  test('finds earliest and latest photos with valid timestamps and URLs for quick comparison', () => {
    const p1 = { photoId: 1, attachmentId: 1, episodeId: 5, locationId: 7, capturedAt: '2026-12-12T10:00:00+07:00', progressionStage: null, fileUrl: 'https://example.test/1.jpg' };
    const p2 = { photoId: 2, attachmentId: 2, episodeId: 5, locationId: 7, capturedAt: '2026-12-10T10:00:00+07:00', progressionStage: null, fileUrl: 'https://example.test/2.jpg' };
    const p3 = { photoId: 3, attachmentId: 3, episodeId: 5, locationId: 7, capturedAt: '2026-12-15T10:00:00+07:00', progressionStage: null, fileUrl: 'https://example.test/3.jpg' };

    expect(findFirstAndLatestPhotos([p1])).toBeNull();
    const pair = findFirstAndLatestPhotos([p1, p2, p3]);
    expect(pair?.first.photoId).toBe(2);
    expect(pair?.latest.photoId).toBe(3);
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

  test('formats and parses Lund-Browder body regions and blocks duplicates in episode', () => {
    expect(regionLabels('front')).toContain('Mí mắt phải');
    expect(regionLabels('front')).toContain('Môi');
    expect(regionLabels('front')).toContain('Vùng sinh dục');
    expect(regionLabels('back')).toContain('Thắt lưng');

    const formatted = bodyLocationName('Ngực phải', 'front');
    expect(formatted).toBe('Ngực phải (trước)');
    expect(parseBodyLocation(formatted)).toEqual({ label: 'Ngực phải', side: 'front' });
    expect(parseBodyLocation('Vị trí cũ tùy ý')).toBeNull();

    const locs = [{ locationId: 1, episodeId: 5, bodyLocation: 'Ngực phải (trước)', onsetAt: null }];
    expect(hasDuplicateBodyLocation('ngực phải (trước)', locs)).toBe(true);
    expect(hasDuplicateBodyLocation('ngực phải (trước)', locs, 1)).toBe(false);
  });

  test('validates rich episode metadata including occurrence_context=Khac and duration unit', () => {
    const missingOther = validateEpisodeDraft(
      {
        name: 'Đợt 1',
        onsetAt: '2026-12-20T08:00:00+07:00',
        occurrenceContext: 'Khac',
        otherOccurrenceContext: '',
        medicationUsedNearOnset: '',
        medicationDurationBeforeOnset: '',
        timeUnit: 'day',
        details: '',
      },
      'create',
      10,
    );
    expect(missingOther.valid).toBe(false);

    const ok = validateEpisodeDraft(
      {
        name: 'Đợt sau ăn',
        onsetAt: '2026-12-20T08:00:00+07:00',
        occurrenceContext: 'Sau an',
        otherOccurrenceContext: 'ignored',
        medicationUsedNearOnset: 'Cetirizine',
        medicationDurationBeforeOnset: '3',
        timeUnit: 'day',
        details: 'Ngứa nhiều',
      },
      'create',
      10,
    );
    expect(ok.valid).toBe(true);
    if (ok.valid) {
      expect(ok.body).toEqual({
        chronic_record_id: '10',
        lesion_episode_name: 'Đợt sau ăn',
        onset_at: '2026-12-20T08:00:00+07:00',
        occurrence_context: 'Sau an',
        medication_used_near_onset: 'Cetirizine',
        medication_duration_before_onset: '3',
        time_unit: 'day',
        episode_details: 'Ngứa nhiều',
      });
    }
  });

  test('maps progression stage codes to Vietnamese display labels', () => {
    expect(progressionStageLabel('start')).toBe('Khởi phát');
    expect(progressionStageLabel('peak')).toBe('Đỉnh điểm');
    expect(progressionStageLabel('normal')).toBe('Bình thường');
    expect(progressionStageLabel('')).toBe('');
  });
});
