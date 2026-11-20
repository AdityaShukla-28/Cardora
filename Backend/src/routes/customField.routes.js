const express = require('express');
const router = express.Router();
const customFieldController = require('../controllers/customField.controller');
const { requireAuth, authorizeRoles } = require('../middlewares/auth.middleware');

router.use(requireAuth);

// R5 (Recovery §19): Business Admin manages any school of their business, School Admin
// manages their own school, School Staff can read definitions (to enter values) only.
router.get('/', authorizeRoles('business_admin', 'school_admin', 'school_staff'), customFieldController.list);
router.get('/backfill-status', authorizeRoles('business_admin', 'school_admin'), customFieldController.backfillStatus);
router.post('/', authorizeRoles('business_admin', 'school_admin'), customFieldController.create);
router.patch('/:definitionId', authorizeRoles('business_admin', 'school_admin'), customFieldController.update);
router.patch('/:definitionId/archive', authorizeRoles('business_admin', 'school_admin'), customFieldController.archive);
router.patch('/:definitionId/backfill', authorizeRoles('business_admin', 'school_admin'), customFieldController.changeBackfill);

module.exports = router;
