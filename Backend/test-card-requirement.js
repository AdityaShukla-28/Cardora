require('dotenv').config();
const mongoose = require('mongoose');
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const CustomFieldDefinition = require('./src/models/CustomFieldDefinition');
const CardRequirement = require('./src/models/CardRequirement');
const app = require('./src/app');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-card-requirement', async ({ registry, tag, email, startServer }) => {
  // Automatic index creation is disabled; init() only ensures the collection exists
  // (needed before the transaction tests). The unique partial index this suite relies
  // on is verified by connectTestDb() and created via test-utils/setupTestIndexes.js.
  await CardRequirement.init();

  const { baseUrl } = await startServer(app);

  // Every document is tracked; requirements created through the API are owned by the
  // tracked test schools and are resolved to exact ids at cleanup time.
  const business1 = registry.track(Business, await Business.create({ name: tag('CardReq Business 1') }));
  const business2 = registry.track(Business, await Business.create({ name: tag('CardReq Business 2') }));

  const school1 = registry.track(School, await School.create({ name: tag('CardReq School 1'), businessId: business1._id, status: 'active' }));
  const school2 = registry.track(School, await School.create({ name: tag('CardReq School 2'), businessId: business1._id, status: 'active' }));
  const school3 = registry.track(School, await School.create({ name: tag('CardReq School 3'), businessId: business2._id, status: 'active' }));

  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);

  const ba1 = registry.track(User, await User.create({ businessId: business1._id, role: 'business_admin', name: 'BA 1', email: email('ba1', 'cardreq.com'), passwordHash }));
  const ba2 = registry.track(User, await User.create({ businessId: business2._id, role: 'business_admin', name: 'BA 2', email: email('ba2', 'cardreq.com'), passwordHash }));
  const sa1 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_admin', name: 'SA 1', email: email('sa1', 'cardreq.com'), passwordHash }));
  const ss1 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_staff', name: 'SS 1', email: email('ss1', 'cardreq.com'), passwordHash }));

  // Custom Fields
  const custom1 = registry.track(CustomFieldDefinition, await CustomFieldDefinition.create({ schoolId: school1._id, name: 'Blood Group', type: 'select', status: 'active' }));
  const custom2 = registry.track(CustomFieldDefinition, await CustomFieldDefinition.create({ schoolId: school2._id, name: 'Bus Route', type: 'text', status: 'active' }));
  const custom3Archived = registry.track(CustomFieldDefinition, await CustomFieldDefinition.create({ schoolId: school1._id, name: 'Old Field', type: 'text', status: 'archived' }));

  const request = async (method, path, body = null, cookie = '') => {
    console.log(`[REQ START] ${method} ${path}`);
    const options = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers['Cookie'] = cookie;
    const res = await fetch(`${baseUrl}${path}`, options);
    const data = await res.json().catch(() => ({}));
    console.log(`[REQ DONE] ${method} ${path} -> ${res.status}`);
    return { status: res.status, data, headers: res.headers };
  };

  const getCookie = (headers) => (headers.get('set-cookie') || '').split(';')[0];

  const ba1Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(ba1.businessId), email: ba1.email, password })).headers);
  const ba2Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(ba2.businessId), email: ba2.email, password })).headers);
  const sa1Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(sa1.businessId), email: sa1.email, password })).headers);
  const ss1Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(ss1.businessId), email: ss1.email, password })).headers);

  console.log('--- RUNNING CARD REQUIREMENT TESTS ---');

  // 1. Business Admin creates requirement
  console.log('Step 1: BA create requirement');
  const validReqBody = {
    schoolId: school1._id.toString(),
    name: 'Standard ID Card',
    requiredFields: [
      { source: 'core', fieldKey: 'firstName', required: true },
      { source: 'core', fieldKey: 'lastName', required: true },
      { source: 'academic', fieldKey: 'rollNumber', required: false },
      { source: 'custom', customFieldDefinitionId: custom1._id.toString(), required: true }
    ]
  };

  let res = await request('POST', '/api/card-requirements', validReqBody, ba1Cookie);
  console.assert(res.status === 201 && res.data.requirement.name === 'Standard ID Card', 'BA can create requirement');
  const reqId = res.data.requirement._id;
  registry.track(CardRequirement, reqId);

  // 2. Business Admin lists requirements
  res = await request('GET', `/api/card-requirements?schoolId=${school1._id}`, null, ba1Cookie);
  console.assert(res.status === 200 && res.data.requirements.length === 1, 'BA can list requirements');

  // 3. Business Admin retrieves requirement
  res = await request('GET', `/api/card-requirements/${reqId}`, null, ba1Cookie);
  console.assert(res.status === 200 && res.data.requirement._id === reqId, 'BA can get requirement');

  // 4. Activate requirement A to establish the school's active requirement
  res = await request('PATCH', `/api/card-requirements/${reqId}/activate`, null, ba1Cookie);
  console.assert(res.status === 200 && res.data.requirement.status === 'active', 'BA can activate requirement A');

  // 4a. Generic PATCH attempting status: 'archived' is rejected
  res = await request('PATCH', `/api/card-requirements/${reqId}`, { status: 'archived' }, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('Status cannot be updated through generic PATCH'), 'Generic PATCH attempting status: archived is rejected');
  let checkADoc = await CardRequirement.findById(reqId);
  console.assert(checkADoc.status === 'active', 'Rejected PATCH attempting archived leaves database status unchanged');

  // 4b. Generic PATCH attempting status: 'active' is rejected
  res = await request('PATCH', `/api/card-requirements/${reqId}`, { status: 'active' }, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('Status cannot be updated through generic PATCH'), 'Generic PATCH attempting status: active is rejected');
  checkADoc = await CardRequirement.findById(reqId);
  console.assert(checkADoc.status === 'active', 'Rejected PATCH attempting active leaves database status unchanged');

  // 4c. Generic PATCH can still update permitted fields (e.g. name)
  res = await request('PATCH', `/api/card-requirements/${reqId}`, { name: 'Standard ID Card Updated' }, ba1Cookie);
  console.assert(res.status === 200 && res.data.requirement.name === 'Standard ID Card Updated', 'Generic PATCH can update permitted fields');
  checkADoc = await CardRequirement.findById(reqId);
  console.assert(checkADoc.status === 'active' && checkADoc.name === 'Standard ID Card Updated', 'Database document reflects name update while maintaining active status');

  // 5. School Admin cannot manage requirements
  res = await request('POST', '/api/card-requirements', validReqBody, sa1Cookie);
  console.assert(res.status === 403, 'SA cannot create requirement');
  
  res = await request('GET', `/api/card-requirements/${reqId}`, null, sa1Cookie);
  console.assert(res.status === 403, 'SA cannot get requirement');

  // 6. Staff cannot manage requirements
  res = await request('POST', '/api/card-requirements', validReqBody, ss1Cookie);
  console.assert(res.status === 403, 'SS cannot create requirement');

  // 7. Cross-business access rejected
  res = await request('POST', '/api/card-requirements', { ...validReqBody, schoolId: school3._id.toString() }, ba1Cookie);
  console.assert(res.status === 403, 'Cross-business access rejected');

  res = await request('GET', `/api/card-requirements/${reqId}`, null, ba2Cookie);
  console.assert(res.status === 404, 'BA cannot read outside business requirement');

  // 8. Cross-school custom field reference rejected
  const invalidReqBody1 = {
    schoolId: school1._id.toString(),
    name: 'Test',
    requiredFields: [
      { source: 'custom', customFieldDefinitionId: custom2._id.toString(), required: true }
    ]
  };
  res = await request('POST', '/api/card-requirements', invalidReqBody1, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('not found or does not belong to this school'), 'Cross-school custom field rejected');

  // 9. Archived custom field rejected
  const invalidReqBody2 = {
    schoolId: school1._id.toString(),
    name: 'Test',
    requiredFields: [
      { source: 'custom', customFieldDefinitionId: custom3Archived._id.toString(), required: true }
    ]
  };
  res = await request('POST', '/api/card-requirements', invalidReqBody2, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('is archived and cannot be added'), 'Archived custom field rejected');

  // 10. Duplicate core field rejected
  const invalidReqBody3 = {
    schoolId: school1._id.toString(),
    name: 'Test',
    requiredFields: [
      { source: 'core', fieldKey: 'firstName', required: true },
      { source: 'core', fieldKey: 'firstName', required: false }
    ]
  };
  res = await request('POST', '/api/card-requirements', invalidReqBody3, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('Duplicate core fieldKey: firstName'), 'Duplicate core field rejected');

  // 11. Duplicate academic field rejected
  const invalidReqBody4 = {
    schoolId: school1._id.toString(),
    name: 'Test',
    requiredFields: [
      { source: 'academic', fieldKey: 'rollNumber', required: true },
      { source: 'academic', fieldKey: 'rollNumber', required: false }
    ]
  };
  res = await request('POST', '/api/card-requirements', invalidReqBody4, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('Duplicate academic fieldKey: rollNumber'), 'Duplicate academic field rejected');

  // 12. Duplicate custom field rejected
  const invalidReqBody5 = {
    schoolId: school1._id.toString(),
    name: 'Test',
    requiredFields: [
      { source: 'custom', customFieldDefinitionId: custom1._id.toString(), required: true },
      { source: 'custom', customFieldDefinitionId: custom1._id.toString(), required: false }
    ]
  };
  res = await request('POST', '/api/card-requirements', invalidReqBody5, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('Duplicate custom field reference'), 'Duplicate custom field rejected');

  // 13. Invalid source/fieldKey rejected
  const invalidReqBody6 = {
    schoolId: school1._id.toString(),
    name: 'Test',
    requiredFields: [
      { source: 'core', fieldKey: 'invalidFieldHere', required: true }
    ]
  };
  res = await request('POST', '/api/card-requirements', invalidReqBody6, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('Invalid core fieldKey'), 'Invalid core field rejected');

  // 14. Core field with customFieldDefinitionId rejected
  const invalidReqBody7 = {
    schoolId: school1._id.toString(),
    name: 'Test',
    requiredFields: [
      { source: 'core', fieldKey: 'firstName', customFieldDefinitionId: custom1._id.toString(), required: true }
    ]
  };
  res = await request('POST', '/api/card-requirements', invalidReqBody7, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('customFieldDefinitionId is not allowed for core fields'), 'Core with customFieldDefinitionId rejected');

  // 15. Academic field with customFieldDefinitionId rejected
  const invalidReqBody8 = {
    schoolId: school1._id.toString(),
    name: 'Test',
    requiredFields: [
      { source: 'academic', fieldKey: 'rollNumber', customFieldDefinitionId: custom1._id.toString(), required: true }
    ]
  };
  res = await request('POST', '/api/card-requirements', invalidReqBody8, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('customFieldDefinitionId is not allowed for academic fields'), 'Academic with customFieldDefinitionId rejected');

  // 16. Custom field with fieldKey rejected
  const invalidReqBody9 = {
    schoolId: school1._id.toString(),
    name: 'Test',
    requiredFields: [
      { source: 'custom', customFieldDefinitionId: custom1._id.toString(), fieldKey: 'firstName', required: true }
    ]
  };
  res = await request('POST', '/api/card-requirements', invalidReqBody9, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('fieldKey is not allowed for custom fields'), 'Custom with fieldKey rejected');

  // 17. Generic PATCH cannot set status to active
  res = await request('PATCH', `/api/card-requirements/${reqId}`, { status: 'active' }, ba1Cookie);
  console.assert(res.status === 400, 'Generic PATCH cannot set status to active');

  // 18. Direct Mongoose model default status is archived
  const directModelReq = new CardRequirement({ schoolId: school1._id, name: 'Direct Model Creation' });
  console.assert(directModelReq.status === 'archived', 'CardRequirement model defaults to archived');

  // 19. Included vs required distinction verification
  const createdReqDoc = await CardRequirement.findById(reqId);
  const coreFirst = createdReqDoc.requiredFields.find(f => f.fieldKey === 'firstName');
  const acadRoll = createdReqDoc.requiredFields.find(f => f.fieldKey === 'rollNumber');
  console.assert(coreFirst && coreFirst.required === true, 'firstName is included and required');
  console.assert(acadRoll && acadRoll.required === false, 'rollNumber is included but optional (not required)');

  console.log('--- RUNNING LIFECYCLE TESTS ---');

  // Reactivate the original requirement A
  res = await request('PATCH', `/api/card-requirements/${reqId}/activate`, null, ba1Cookie);
  console.assert(res.status === 200 && res.data.requirement.status === 'active', 'BA can activate requirement A');

  // Create Requirement B without changing A
  res = await request('POST', '/api/card-requirements', { ...validReqBody, name: 'Requirement B' }, ba1Cookie);
  console.assert(res.status === 201 && res.data.requirement.status === 'archived', 'Requirement B is created as archived');
  const reqIdB = res.data.requirement._id;
  registry.track(CardRequirement, reqIdB);

  // Confirm A is active, B is archived
  let reqA = await request('GET', `/api/card-requirements/${reqId}`, null, ba1Cookie);
  let reqB = await request('GET', `/api/card-requirements/${reqIdB}`, null, ba1Cookie);
  console.assert(reqA.data.requirement.status === 'active' && reqB.data.requirement.status === 'archived', 'A is active, B is archived');

  // Activate B
  res = await request('PATCH', `/api/card-requirements/${reqIdB}/activate`, null, ba1Cookie);
  console.assert(res.status === 200 && res.data.requirement.status === 'active', 'BA can activate requirement B');

  // Confirm A is archived, B is active
  reqA = await request('GET', `/api/card-requirements/${reqId}`, null, ba1Cookie);
  reqB = await request('GET', `/api/card-requirements/${reqIdB}`, null, ba1Cookie);
  console.assert(reqA.data.requirement.status === 'archived' && reqB.data.requirement.status === 'active', 'A is archived, B is active');

  // Confirm exactly ONE active requirement exists for the school
  const allReqs = await request('GET', `/api/card-requirements?schoolId=${school1._id}`, null, ba1Cookie);
  const activeCount = allReqs.data.requirements.filter(r => r.status === 'active').length;
  console.assert(activeCount === 1, 'Exactly ONE active requirement exists');

  // Activate B again (Idempotent)
  res = await request('PATCH', `/api/card-requirements/${reqIdB}/activate`, null, ba1Cookie);
  console.assert(res.status === 200 && res.data.requirement.status === 'active', 'Activating an already active requirement is idempotent');

  // Create Requirement C
  res = await request('POST', '/api/card-requirements', { ...validReqBody, name: 'Requirement C' }, ba1Cookie);
  const reqIdC = res.data.requirement._id;
  registry.track(CardRequirement, reqIdC);

  // Activate C
  await request('PATCH', `/api/card-requirements/${reqIdC}/activate`, null, ba1Cookie);

  // Confirm A=archived, B=archived, C=active
  reqA = await request('GET', `/api/card-requirements/${reqId}`, null, ba1Cookie);
  reqB = await request('GET', `/api/card-requirements/${reqIdB}`, null, ba1Cookie);
  let reqC = await request('GET', `/api/card-requirements/${reqIdC}`, null, ba1Cookie);
  console.assert(reqA.data.requirement.status === 'archived' && reqB.data.requirement.status === 'archived' && reqC.data.requirement.status === 'active', 'A and B are archived, C is active');

  // Test Activation Failure (cross-business)
  res = await request('PATCH', `/api/card-requirements/${reqIdC}/activate`, null, ba2Cookie);
  console.assert(res.status === 404 || res.status === 403, 'Cross-business activation rejected');

  // Test Activation Failure (School Admin)
  res = await request('PATCH', `/api/card-requirements/${reqIdC}/activate`, null, sa1Cookie);
  console.assert(res.status === 403, 'School Admin activation rejected');

  // Test Activation Failure (School Staff)
  res = await request('PATCH', `/api/card-requirements/${reqIdC}/activate`, null, ss1Cookie);
  console.assert(res.status === 403, 'School Staff activation rejected');

  console.log('--- RUNNING INELIGIBLE CUSTOM FIELD & TRANSACTION INTEGRITY TESTS ---');

  // 20. Ineligible custom field definition at activation:
  // Create a requirement referencing an active custom field, then archive the custom field, then attempt to activate
  const customTemp = registry.track(CustomFieldDefinition, await CustomFieldDefinition.create({ schoolId: school1._id, name: 'Temp Field', type: 'text', status: 'active' }));
  const reqWithTempRes = await request('POST', '/api/card-requirements', {
    schoolId: school1._id.toString(),
    name: 'Requirement with Temp Custom Field',
    requiredFields: [
      { source: 'custom', customFieldDefinitionId: customTemp._id.toString(), required: true }
    ]
  }, ba1Cookie);
  console.assert(reqWithTempRes.status === 201, 'Requirement created with active custom field');
  const reqTempId = reqWithTempRes.data.requirement._id;
  registry.track(CardRequirement, reqTempId);

  // Now archive the custom field definition
  await CustomFieldDefinition.findByIdAndUpdate(customTemp._id, { status: 'archived' });

  // Attempting to activate requirement with now-archived custom field must fail with 400
  res = await request('PATCH', `/api/card-requirements/${reqTempId}/activate`, null, ba1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('is archived and cannot be added'), 'Cannot activate requirement referencing an archived custom field');

  // Verify previous active requirement (reqIdC) remains active after failed activation
  const reqCStillActiveAfterFailedActivation = await CardRequirement.findById(reqIdC);
  console.assert(reqCStillActiveAfterFailedActivation.status === 'active', 'Previous active requirement remains active after failed activation attempt');
  const activeCountAfterFailedActivation = await CardRequirement.countDocuments({ schoolId: school1._id, status: 'active' });
  console.assert(activeCountAfterFailedActivation === 1, 'Exactly ONE active requirement remains in database after failed activation attempt');

  // Verify transaction abort rollback: simulate an aborted transaction
  const abortSession = await mongoose.startSession();
  abortSession.startTransaction();
  await CardRequirement.updateMany({ schoolId: school1._id, status: 'active' }, { $set: { status: 'archived' } }, { session: abortSession });
  await abortSession.abortTransaction();
  abortSession.endSession();
  const reqCStillActiveAfterAbort = await CardRequirement.findById(reqIdC);
  console.assert(reqCStillActiveAfterAbort.status === 'active', 'Transaction failure rolls back and does not leave school without its active requirement');

  // 21. Database enforcement of at most one active requirement per school (DB unique partial index)
  let duplicateIndexCaught = false;
  try {
    await CardRequirement.create({
      schoolId: school1._id,
      name: 'Direct Active Duplicate',
      status: 'active',
      requiredFields: []
    });
  } catch (err) {
    if (err.code === 11000) {
      duplicateIndexCaught = true;
    }
  }
  console.assert(duplicateIndexCaught, 'Database-level unique partial index enforces at most one active requirement per school');

  // 22. Concurrent activation attempts
  const concReq1Res = await request('POST', '/api/card-requirements', { ...validReqBody, name: 'Concurrent 1' }, ba1Cookie);
  const concReq2Res = await request('POST', '/api/card-requirements', { ...validReqBody, name: 'Concurrent 2' }, ba1Cookie);
  const c1Id = concReq1Res.data.requirement._id;
  const c2Id = concReq2Res.data.requirement._id;
  registry.track(CardRequirement, [c1Id, c2Id]);

  // Run activations concurrently
  await Promise.all([
    request('PATCH', `/api/card-requirements/${c1Id}/activate`, null, ba1Cookie),
    request('PATCH', `/api/card-requirements/${c2Id}/activate`, null, ba1Cookie)
  ]);

  // Verify exactly one requirement is active in the database
  const activeReqsInDb = await CardRequirement.find({ schoolId: school1._id, status: 'active' });
  console.assert(activeReqsInDb.length === 1, 'Concurrent activation resolves with exactly ONE active requirement');

  console.log('--- ALL CARD REQUIREMENT TESTS COMPLETED ---');
});
