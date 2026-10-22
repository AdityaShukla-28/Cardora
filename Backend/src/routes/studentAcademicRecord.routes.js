const express = require('express');
const router = express.Router();
const studentAcademicRecordController = require('../controllers/studentAcademicRecord.controller');
const { requireAuth, authorizeRoles } = require('../middlewares/auth.middleware');

router.use(requireAuth);
// All 3 standard roles have access to academic record endpoints.
// Historical restrictions for staff are enforced in the controller business logic.
router.use(authorizeRoles('business_admin', 'school_admin', 'school_staff'));

router.post('/', studentAcademicRecordController.create);
router.get('/', studentAcademicRecordController.list);
router.get('/:recordId', studentAcademicRecordController.getById);
router.patch('/:recordId', studentAcademicRecordController.update);

module.exports = router;
