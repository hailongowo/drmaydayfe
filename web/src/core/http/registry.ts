function endpoint(
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  path: string,
  status: 200 | 201,
  auth: 'public' | 'bearer' | 'signed',
  body: 'none' | 'json' | 'multipart',
  response: 'object' | 'list' | 'void' | 'binary',
  query: readonly string[] = [],
  altStatus?: 200 | 201,
) {
  return { method, path, status, altStatus, auth, body, response, query };
}

/** Doctor-authorized endpoints from backend/API_SPECIFICATION.md + Phase 8 sync (69d5562). */
export const registry = {
  // Auth & Profile
  A01: endpoint('PUT', '/api/v1/auth/change-password', 200, 'bearer', 'json', 'void'),
  A02: endpoint('POST', '/api/v1/auth/forgot-password', 200, 'public', 'json', 'void'),
  A03: endpoint('POST', '/api/v1/auth/login', 200, 'public', 'json', 'object'),
  A04: endpoint('POST', '/api/v1/auth/logout', 200, 'bearer', 'json', 'void'),
  A05: endpoint('POST', '/api/v1/auth/refresh-token', 200, 'public', 'json', 'object'),
  A07: endpoint('POST', '/api/v1/auth/reset-password', 200, 'public', 'json', 'object'),
  A08: endpoint('GET', '/api/v1/profile/employee', 200, 'bearer', 'none', 'object'),
  A12: endpoint('GET', '/api/v1/profile/person', 200, 'bearer', 'none', 'object'),
  A13: endpoint('PUT', '/api/v1/profile/person', 200, 'bearer', 'json', 'object'),
  AV01: endpoint('PUT', '/api/v1/profile/avatar', 200, 'bearer', 'multipart', 'object'),
  AV02: endpoint('DELETE', '/api/v1/profile/avatar', 200, 'bearer', 'none', 'void'),
  AV03: endpoint('GET', '/api/v1/files/avatars/{file_name}', 200, 'signed', 'none', 'binary', ['expires', 'signature']),

  // Doctor Patient Directory
  DP01: endpoint('GET', '/api/v1/doctor/patients/search', 200, 'bearer', 'none', 'object', ['q', 'page', 'page_size']),
  DP02: endpoint('GET', '/api/v1/doctor/patients/{patient_id}', 200, 'bearer', 'none', 'object'),

  // Medical Records & Context
  A61: endpoint('POST', '/api/v1/patients/{patient_id}/medical-records', 201, 'bearer', 'json', 'object'),
  A69: endpoint('GET', '/api/v1/medical-records/{id}', 200, 'bearer', 'none', 'object'),
  A71: endpoint('GET', '/api/v1/medical-records', 200, 'bearer', 'none', 'object', ['patient_id', 'record_type', 'status', 'page']),
  A75: endpoint('PUT', '/api/v1/medical-records/{id}', 200, 'bearer', 'json', 'object'),
  A76: endpoint('PUT', '/api/v1/acute-diagnosis', 200, 'bearer', 'json', 'object'),
  A78: endpoint('PUT', '/api/v1/allergy-context', 200, 'bearer', 'json', 'object'),
  A79: endpoint('PUT', '/api/v1/chronic-diagnosis', 200, 'bearer', 'json', 'object'),
  A81: endpoint('PUT', '/api/v1/infection-status', 200, 'bearer', 'json', 'object'),
  A82: endpoint('PUT', '/api/v1/previous-episodes', 200, 'bearer', 'json', 'object'),
  A83: endpoint('PUT', '/api/v1/self-history', 201, 'bearer', 'json', 'object', [], 200),
  FB03: endpoint('GET', '/api/v1/medical_records/{id}/answers', 200, 'bearer', 'none', 'list'),
  AI02: endpoint('GET', '/api/v1/answer-images/{answer_id}', 200, 'bearer', 'none', 'list'),
  A55: endpoint('GET', '/api/v1/triage/red-alert', 200, 'bearer', 'none', 'list', ['patient_id', 'has_anaphylaxis_risk']),

  // Visits & Vitals
  A60: endpoint('POST', '/api/v1/exams', 201, 'bearer', 'json', 'object'),
  A65: endpoint('GET', '/api/v1/exams/{exam_id}', 200, 'bearer', 'none', 'object'),
  A66: endpoint('GET', '/api/v1/exams', 200, 'bearer', 'none', 'list', ['record_id', 'status']),
  A70: endpoint('GET', '/api/v1/patients/{patient_id}/medical-records/history', 200, 'bearer', 'none', 'list'),
  A72: endpoint('PUT', '/api/v1/exams/{exam_id}', 200, 'bearer', 'json', 'object'),
  A59: endpoint('POST', '/api/v1/vital-signs', 201, 'bearer', 'json', 'object'),
  A68: endpoint('GET', '/api/v1/vital-signs', 200, 'bearer', 'none', 'list', ['exam_id']),

  // Clinical Findings, Labs, Activity & PROMs
  A77: endpoint('PUT', '/api/v1/acute-exam-findings', 200, 'bearer', 'json', 'object'),
  A80: endpoint('PUT', '/api/v1/chronic-exam-findings', 200, 'bearer', 'json', 'object'),
  A92: endpoint('GET', '/api/v1/lab-results', 200, 'bearer', 'none', 'object', ['exam_id']),
  A93: endpoint('PUT', '/api/v1/lab-results', 201, 'bearer', 'json', 'object', [], 200),
  CL01: endpoint('GET', '/api/v1/activity-assessments', 200, 'bearer', 'none', 'object', ['exam_id']),
  CL02: endpoint('PUT', '/api/v1/activity-assessments', 200, 'bearer', 'json', 'object', [], 201),
  CL03: endpoint('GET', '/api/v1/proms', 200, 'bearer', 'none', 'object', ['exam_id']),
  CL04: endpoint('PUT', '/api/v1/proms', 200, 'bearer', 'json', 'object', [], 201),
  B01: endpoint('GET', '/api/v1/exams/{exam_id}/pre-visit-report', 200, 'bearer', 'none', 'object'),

  // Lesions & Stimulation Tests
  A133: endpoint('GET', '/api/v1/wheal-characteristics', 200, 'bearer', 'none', 'list'),
  A67: endpoint('GET', '/api/v1/lesion-details', 200, 'bearer', 'none', 'list', ['exam_id']),
  A58: endpoint('POST', '/api/v1/lesion-details', 201, 'bearer', 'json', 'list'),
  A74: endpoint('PUT', '/api/v1/lesion-details/{record_type}/{lesion_detail_id}', 200, 'bearer', 'json', 'object'),
  A63: endpoint('DELETE', '/api/v1/lesion-details/{record_type}/{lesion_detail_id}', 200, 'bearer', 'none', 'void'),
  A119: endpoint('GET', '/api/v1/test-types', 200, 'bearer', 'none', 'list'),
  A121: endpoint('POST', '/api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session/results', 201, 'bearer', 'json', 'list'),
  A122: endpoint('DELETE', '/api/v1/stimulation-test-results/{stimulation_test_result_id}', 200, 'bearer', 'none', 'void'),
  A123: endpoint('PUT', '/api/v1/stimulation-test-results/{stimulation_test_result_id}', 200, 'bearer', 'json', 'object'),
  A124: endpoint('GET', '/api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session', 200, 'bearer', 'none', 'object'),
  A125: endpoint('PUT', '/api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session', 200, 'bearer', 'json', 'object'),

  // Prescriptions & Stop Instructions
  A129: endpoint('GET', '/api/v1/medicines', 200, 'bearer', 'none', 'list', ['treatment_group']),
  A94: endpoint('POST', '/api/v1/prescriptions', 201, 'bearer', 'json', 'object'),
  A95: endpoint('GET', '/api/v1/prescriptions', 200, 'bearer', 'none', 'list', ['record_id', 'exam_id', 'prescription_status', 'prescribed_from', 'prescribed_to', 'page', 'page_size']),
  A96: endpoint('GET', '/api/v1/stop-instructions', 200, 'bearer', 'none', 'object', ['prescription_id']),
  A97: endpoint('PUT', '/api/v1/prescriptions/{prescription_id}', 200, 'bearer', 'json', 'object'),
  A98: endpoint('PUT', '/api/v1/stop-instructions', 200, 'bearer', 'json', 'object'),

  // Read-only Patient Diaries, Gallery & Clinic Attachments
  A86: endpoint('GET', '/api/v1/uas7-cycles/{id}', 200, 'bearer', 'none', 'object'),
  A88: endpoint('GET', '/api/v1/patients/{patient_id}/uas7-cycles', 200, 'bearer', 'none', 'list'),
  A136: endpoint('GET', '/api/v1/aas7-scores/patient/{patient_id}', 200, 'bearer', 'none', 'list', ['from_date', 'to_date']),
  A99: endpoint('POST', '/api/v1/attachments', 201, 'bearer', 'multipart', 'object'),
  A100: endpoint('DELETE', '/api/v1/attachments/{attachment_id}', 200, 'bearer', 'none', 'void'),
  A101: endpoint('GET', '/api/v1/attachments', 200, 'bearer', 'none', 'list', ['record_id']),
  A102: endpoint('GET', '/api/v1/files/attachments/{file_name}', 200, 'signed', 'none', 'binary', ['expires', 'signature']),
  A113: endpoint('GET', '/api/v1/lesion-locations', 200, 'bearer', 'none', 'list', ['episode_id']),
  A114: endpoint('GET', '/api/v1/lesion-photos', 200, 'bearer', 'none', 'list', ['location_id', 'episode_id']),
  A115: endpoint('GET', '/api/v1/lesion-episodes', 200, 'bearer', 'none', 'list', ['chronic_record_id']),

  // Notifications
  N01: endpoint('GET', '/api/v1/notifications', 200, 'bearer', 'none', 'object', ['page', 'page_size']),
  N02: endpoint('PUT', '/api/v1/notifications/{id}/read', 200, 'bearer', 'none', 'object'),
  N03: endpoint('DELETE', '/api/v1/notifications/{id}', 200, 'bearer', 'none', 'void'),
} as const;

export type Operation = keyof typeof registry;
