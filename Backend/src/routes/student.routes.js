const express = require('express');
const router = express.Router();
const studentController = require('../controllers/student.controller');
const { requireAuth, authorizeRoles } = require('../middlewares/auth.middleware');

router.use(requireAuth);
// All 3 standard roles have access to student management within their scopes
router.use(authorizeRoles('business_admin', 'school_admin', 'school_staff'));

router.post('/', studentController.create);
router.get('/', studentController.list);
router.get('/:studentId', studentController.getById);
router.get('/:studentId/card-readiness', studentController.cardReadiness);
router.patch('/:studentId', studentController.update);
router.patch('/:studentId/activate', studentController.activate);
router.patch('/:studentId/deactivate', studentController.deactivate);

module.exports = router;
