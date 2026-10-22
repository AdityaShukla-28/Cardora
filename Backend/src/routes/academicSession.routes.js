const express = require('express');
const router = express.Router();
const academicSessionController = require('../controllers/academicSession.controller');
const { requireAuth, authorizeRoles } = require('../middlewares/auth.middleware');

router.use(requireAuth);

// Read paths available to all three roles
router.get('/', authorizeRoles('business_admin', 'school_admin', 'school_staff'), academicSessionController.list);
router.get('/:sessionId', authorizeRoles('business_admin', 'school_admin', 'school_staff'), academicSessionController.getById);

// Write/Manage paths only for admins
router.post('/', authorizeRoles('business_admin', 'school_admin'), academicSessionController.create);
router.patch('/:sessionId', authorizeRoles('business_admin', 'school_admin'), academicSessionController.update);
router.patch('/:sessionId/activate', authorizeRoles('business_admin', 'school_admin'), academicSessionController.activate);
router.patch('/:sessionId/archive', authorizeRoles('business_admin', 'school_admin'), academicSessionController.archive);

module.exports = router;
