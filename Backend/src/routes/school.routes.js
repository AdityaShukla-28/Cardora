const express = require('express');
const router = express.Router();
const schoolController = require('../controllers/school.controller');
const { requireAuth, authorizeRoles } = require('../middlewares/auth.middleware');

// Apply auth middleware to all routes in this file
router.use(requireAuth);

// Only business_admin can access school management routes
router.use(authorizeRoles('business_admin'));

router.post('/', schoolController.create);
router.get('/', schoolController.list);
router.get('/:schoolId', schoolController.getById);
router.patch('/:schoolId', schoolController.update);
router.patch('/:schoolId/activate', schoolController.activate);
router.patch('/:schoolId/deactivate', schoolController.deactivate);

module.exports = router;
