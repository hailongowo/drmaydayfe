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

/** Doctor & Admin endpoints from backend/API_SPECIFICATION.md + Phase 8 sync (69d5562). */
export const registry = {
  // Auth & Profile
  A01: endpoint('PUT', '/api/v1/auth/change-password', 200, 'bearer', 'json', 'void'),
  A02: endpoint('POST', '/api/v1/auth/forgot-password', 200, 'public', 'json', 'void'),
  A03: endpoint('POST', '/api/v1/auth/login', 200, 'public', 'json', 'object'),
  A04: endpoint('POST', '/api/v1/auth/logout', 200, 'bearer', 'json', 'void'),
  A05: endpoint('POST', '/api/v1/auth/refresh-token', 200, 'public', 'json', 'object'),
  A07: endpoint('POST', '/api/v1/auth/reset-password', 200, 'public', 'json', 'object'),
  A08: endpoint('GET', '/api/v1/profile/employee', 200, 'bearer', 'none', 'object'),
  A09: endpoint('PUT', '/api/v1/profile/employee', 200, 'bearer', 'json', 'object'),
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
  A62: endpoint('DELETE', '/api/v1/medical-records/{id}', 200, 'bearer', 'none', 'void'),
  A69: endpoint('GET', '/api/v1/medical-records/{id}', 200, 'bearer', 'none', 'object'),
  A71: endpoint('GET', '/api/v1/medical-records', 200, 'bearer', 'none', 'object', ['patient_id', 'record_type', 'status', 'page', 'size']),
  A75: endpoint('PUT', '/api/v1/medical-records/{id}', 200, 'bearer', 'json', 'object'),
  A76: endpoint('PUT', '/api/v1/acute-diagnosis', 200, 'bearer', 'json', 'object'),
  A78: endpoint('PUT', '/api/v1/allergy-context', 200, 'bearer', 'json', 'object'),
  A79: endpoint('PUT', '/api/v1/chronic-diagnosis', 200, 'bearer', 'json', 'object'),
  A81: endpoint('PUT', '/api/v1/infection-status', 200, 'bearer', 'json', 'object'),
  A82: endpoint('PUT', '/api/v1/previous-episodes', 200, 'bearer', 'json', 'object'),
  A83: endpoint('PUT', '/api/v1/self-history', 201, 'bearer', 'json', 'object', [], 200),
  FB01: endpoint('GET', '/api/v1/templates/{template_id}', 200, 'bearer', 'none', 'object'),
  FB02: endpoint('POST', '/api/v1/medical_records', 201, 'bearer', 'json', 'object'),
  FB03: endpoint('GET', '/api/v1/medical_records/{id}/answers', 200, 'bearer', 'none', 'list'),
  FB04: endpoint('PUT', '/api/v1/medical_records/{id}/answers', 200, 'bearer', 'json', 'object'),
  FB05: endpoint('GET', '/api/v1/templates/all', 200, 'bearer', 'none', 'object', ['is_active', 'page', 'limit']),
  AI01: endpoint('POST', '/api/v1/answer-images', 201, 'bearer', 'json', 'object'),
  AI02: endpoint('GET', '/api/v1/answer-images/{answer_id}', 200, 'bearer', 'none', 'list'),
  AI03: endpoint('DELETE', '/api/v1/answer-images/{id}', 200, 'bearer', 'none', 'void'),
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

  // Patient Diaries (with doctor UAS7 edit A91), Gallery & Clinic Attachments
  A86: endpoint('GET', '/api/v1/uas7-cycles/{id}', 200, 'bearer', 'none', 'object'),
  A88: endpoint('GET', '/api/v1/patients/{patient_id}/uas7-cycles', 200, 'bearer', 'none', 'list'),
  A89: endpoint('GET', '/api/v1/uas7-scores/patient/{patient_id}', 200, 'bearer', 'none', 'list', ['from_date', 'to_date', 'cycle_id']),
  A91: endpoint('PUT', '/api/v1/uas7-scores/{uas7_score_id}', 200, 'bearer', 'json', 'object'),
  A136: endpoint('GET', '/api/v1/aas7-scores/patient/{patient_id}', 200, 'bearer', 'none', 'list', ['from_date', 'to_date']),
  A99: endpoint('POST', '/api/v1/attachments', 201, 'bearer', 'multipart', 'object'),
  A100: endpoint('DELETE', '/api/v1/attachments/{attachment_id}', 200, 'bearer', 'none', 'void'),
  A101: endpoint('GET', '/api/v1/attachments', 200, 'bearer', 'none', 'list', ['record_id']),
  A102: endpoint('GET', '/api/v1/files/attachments/{file_name}', 200, 'signed', 'none', 'binary', ['expires', 'signature']),
  A103: endpoint('POST', '/api/v1/lesion-episodes', 201, 'bearer', 'json', 'object'),
  A104: endpoint('POST', '/api/v1/lesion-locations', 201, 'bearer', 'json', 'object'),
  A105: endpoint('POST', '/api/v1/lesion-photos', 201, 'bearer', 'json', 'object'),
  A106: endpoint('DELETE', '/api/v1/lesion-episodes/{lesion_episode_id}', 200, 'bearer', 'none', 'void'),
  A107: endpoint('DELETE', '/api/v1/lesion-locations/{lesion_location_id}', 200, 'bearer', 'none', 'void'),
  A108: endpoint('DELETE', '/api/v1/lesion-photos/{photo_id}', 200, 'bearer', 'none', 'void'),
  A109: endpoint('PUT', '/api/v1/lesion-episodes/{lesion_episode_id}', 200, 'bearer', 'json', 'object'),
  A110: endpoint('PUT', '/api/v1/lesion-locations/{lesion_location_id}', 200, 'bearer', 'json', 'object'),
  A111: endpoint('PUT', '/api/v1/lesion-photos/{photo_id}', 200, 'bearer', 'json', 'object'),
  A113: endpoint('GET', '/api/v1/lesion-locations', 200, 'bearer', 'none', 'list', ['episode_id']),
  A114: endpoint('GET', '/api/v1/lesion-photos', 200, 'bearer', 'none', 'list', ['location_id', 'episode_id']),
  A115: endpoint('GET', '/api/v1/lesion-episodes', 200, 'bearer', 'none', 'list', ['chronic_record_id']),

  // Notifications
  N01: endpoint('GET', '/api/v1/notifications', 200, 'bearer', 'none', 'object', ['page', 'page_size']),
  N02: endpoint('PUT', '/api/v1/notifications/{id}/read', 200, 'bearer', 'none', 'object'),
  N03: endpoint('DELETE', '/api/v1/notifications/{id}', 200, 'bearer', 'none', 'void'),

  // Admin: Persons, Users, Staff, Patients
  ADM_PERSON_LIST: endpoint('GET', '/api/v1/admin/persons', 200, 'bearer', 'none', 'object', ['keyword', 'page', 'page_size']),
  ADM_PERSON_CREATE: endpoint('POST', '/api/v1/admin/persons', 201, 'bearer', 'json', 'object', [], 200),
  ADM_PERSON_UPDATE: endpoint('PUT', '/api/v1/admin/persons/{person_id}', 200, 'bearer', 'json', 'object'),
  ADM_USER_LIST: endpoint('GET', '/api/v1/admin/users', 200, 'bearer', 'none', 'object', ['keyword', 'role_id', 'is_active', 'page', 'page_size']),
  ADM_USER_CREATE: endpoint('POST', '/api/v1/admin/users', 201, 'bearer', 'json', 'object', [], 200),
  ADM_USER_UPDATE: endpoint('PUT', '/api/v1/admin/users/{user_id}', 200, 'bearer', 'json', 'object'),
  ADM_USER_DELETE: endpoint('DELETE', '/api/v1/admin/users/{user_id}', 200, 'bearer', 'none', 'void'),
  ADM_USER_ROLE: endpoint('PUT', '/api/v1/admin/users/{user_id}/role', 200, 'bearer', 'json', 'object'),
  ADM_PAT_LIST: endpoint('GET', '/api/v1/admin/patients', 200, 'bearer', 'none', 'object', ['keyword', 'page', 'page_size']),
  ADM_PAT_GET: endpoint('GET', '/api/v1/admin/patients/{person_id}', 200, 'bearer', 'none', 'object'),
  ADM_PAT_CREATE: endpoint('POST', '/api/v1/admin/patients', 201, 'bearer', 'json', 'object', [], 200),
  ADM_PAT_UPDATE: endpoint('PUT', '/api/v1/admin/patients/{person_id}', 200, 'bearer', 'json', 'object'),
  ADM_STAFF_LIST: endpoint('GET', '/api/v1/admin/staff', 200, 'bearer', 'none', 'object', ['keyword', 'branch_id', 'page', 'page_size']),
  ADM_STAFF_CREATE: endpoint('POST', '/api/v1/admin/staff', 201, 'bearer', 'json', 'object', [], 200),
  ADM_STAFF_UPDATE: endpoint('PUT', '/api/v1/admin/staff/{person_id}', 200, 'bearer', 'json', 'object'),

  // Admin: Roles & Permissions
  ADM_ROLE_LIST: endpoint('GET', '/api/v1/roles', 200, 'bearer', 'none', 'object', ['keyword', 'page', 'page_size']),
  ADM_ROLE_CREATE: endpoint('POST', '/api/v1/roles', 201, 'bearer', 'json', 'object', [], 200),
  ADM_ROLE_UPDATE: endpoint('PUT', '/api/v1/roles/{role_id}', 200, 'bearer', 'json', 'object'),
  ADM_ROLE_DELETE: endpoint('DELETE', '/api/v1/roles/{role_id}', 200, 'bearer', 'none', 'void'),
  ADM_PERM_LIST: endpoint('GET', '/api/v1/permissions', 200, 'bearer', 'none', 'object', ['keyword', 'page', 'page_size']),
  ADM_PERM_UPDATE: endpoint('PUT', '/api/v1/permissions/{permission_id}', 200, 'bearer', 'json', 'object'),
  ADM_ROLE_PERMS_GET: endpoint('GET', '/api/v1/roles/{role_id}/permissions', 200, 'bearer', 'none', 'object'),
  ADM_ROLE_PERMS_PUT: endpoint('PUT', '/api/v1/roles/{role_id}/permissions', 200, 'bearer', 'json', 'object'),

  // Admin: Branches & Clinics
  ADM_BRANCH_LIST: endpoint('GET', '/api/v1/branches', 200, 'bearer', 'none', 'object', ['keyword', 'page', 'page_size']),
  ADM_BRANCH_GET: endpoint('GET', '/api/v1/branches/{branch_id}', 200, 'bearer', 'none', 'object'),
  ADM_BRANCH_CREATE: endpoint('POST', '/api/v1/branches', 201, 'bearer', 'json', 'object', [], 200),
  ADM_BRANCH_UPDATE: endpoint('PUT', '/api/v1/branches/{branch_id}', 200, 'bearer', 'json', 'object'),
  ADM_BRANCH_DELETE: endpoint('DELETE', '/api/v1/branches/{branch_id}', 200, 'bearer', 'none', 'void'),
  ADM_CLINIC_LIST: endpoint('GET', '/api/v1/branches/{branch_id}/clinics', 200, 'bearer', 'none', 'list'),
  ADM_CLINIC_CREATE: endpoint('POST', '/api/v1/branches/{branch_id}/clinics', 201, 'bearer', 'json', 'object', [], 200),
  ADM_CLINIC_UPDATE: endpoint('PUT', '/api/v1/clinics/{clinic_id}', 200, 'bearer', 'json', 'object'),
  ADM_CLINIC_DELETE: endpoint('DELETE', '/api/v1/clinics/{clinic_id}', 200, 'bearer', 'none', 'void'),

  // Admin: Medical Catalogs CRUD
  ADM_MED_CREATE: endpoint('POST', '/api/v1/medicines', 201, 'bearer', 'json', 'object', [], 200),
  ADM_MED_UPDATE: endpoint('PUT', '/api/v1/medicines/{medicine_id}', 200, 'bearer', 'json', 'object'),
  ADM_MED_DELETE: endpoint('DELETE', '/api/v1/medicines/{medicine_id}', 200, 'bearer', 'none', 'void'),
  ADM_TEST_CREATE: endpoint('POST', '/api/v1/test-types', 201, 'bearer', 'json', 'object', [], 200),
  ADM_TEST_UPDATE: endpoint('PUT', '/api/v1/test-types/{test_type_id}', 200, 'bearer', 'json', 'object'),
  ADM_TEST_DELETE: endpoint('DELETE', '/api/v1/test-types/{test_type_id}', 200, 'bearer', 'none', 'void'),
  ADM_WHEAL_CREATE: endpoint('POST', '/api/v1/wheal-characteristics', 201, 'bearer', 'json', 'object', [], 200),
  ADM_WHEAL_UPDATE: endpoint('PUT', '/api/v1/wheal-characteristics/{characteristic_id}', 200, 'bearer', 'json', 'object'),
  ADM_WHEAL_DELETE: endpoint('DELETE', '/api/v1/wheal-characteristics/{characteristic_id}', 200, 'bearer', 'none', 'void'),

  // Admin: Form Templates, Sections & Questions CRUD
  ADM_TPL_CREATE: endpoint('POST', '/api/v1/templates', 201, 'bearer', 'json', 'object', [], 200),
  ADM_TPL_UPDATE: endpoint('PUT', '/api/v1/templates/{id}', 200, 'bearer', 'json', 'object'),
  ADM_TPL_DELETE: endpoint('DELETE', '/api/v1/templates/{id}', 200, 'bearer', 'none', 'void'),
  ADM_SEC_CREATE: endpoint('POST', '/api/v1/templates/{template_id}/sections', 201, 'bearer', 'json', 'object', [], 200),
  ADM_SEC_UPDATE: endpoint('PUT', '/api/v1/templates/sections/{section_id}', 200, 'bearer', 'json', 'object'),
  ADM_SEC_DELETE: endpoint('DELETE', '/api/v1/templates/sections/{section_id}', 200, 'bearer', 'none', 'void'),
  ADM_Q_CREATE: endpoint('POST', '/api/v1/templates/sections/{section_id}/questions', 201, 'bearer', 'json', 'object', [], 200),
  ADM_Q_UPDATE: endpoint('PUT', '/api/v1/templates/questions/{question_id}', 200, 'bearer', 'json', 'object'),
  ADM_Q_DELETE: endpoint('DELETE', '/api/v1/templates/questions/{question_id}', 200, 'bearer', 'none', 'void'),

  // Admin: API Request Logs (Redis)
  ADM_REQ_LOG_LIST: endpoint('GET', '/api/v1/admin/request-logs', 200, 'bearer', 'none', 'object', [
    'method',
    'status',
    'path',
    'user_id',
    'errors_only',
    'from',
    'to',
    'page',
    'page_size',
  ]),
  ADM_REQ_LOG_STATS: endpoint('GET', '/api/v1/admin/request-logs/stats', 200, 'bearer', 'none', 'object'),
  ADM_REQ_LOG_DETAIL: endpoint('GET', '/api/v1/admin/request-logs/{log_id}', 200, 'bearer', 'none', 'object'),
  ADM_REQ_LOG_CLEAR: endpoint('DELETE', '/api/v1/admin/request-logs', 200, 'bearer', 'none', 'object'),
} as const;

export type Operation = keyof typeof registry;
