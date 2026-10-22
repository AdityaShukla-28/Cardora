const express = require('express');
const router = express.Router();
const userController = require('../controllers/user.controller');
const { requireAuth, authorizeRoles } = require('../middlewares/auth.middleware');

router.use(requireAuth);

router.post('/school-admin', authorizeRoles('business_admin'), userController.createSchoolAdmin);

router.post('/staff', authorizeRoles('business_admin', 'school_admin'), userController.createStaff);

router.get('/', authorizeRoles('business_admin', 'school_admin', 'school_staff'), userController.list);
router.get('/:userId', authorizeRoles('business_admin', 'school_admin', 'school_staff'), userController.getById);

router.patch('/:userId', authorizeRoles('business_admin', 'school_admin'), userController.update);
router.patch('/:userId/activate', authorizeRoles('business_admin', 'school_admin'), userController.activate);
router.patch('/:userId/deactivate', authorizeRoles('business_admin', 'school_admin'), userController.deactivate);

module.exports = router;
