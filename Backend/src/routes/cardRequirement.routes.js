const express = require('express');
const router = express.Router();
const cardRequirementController = require('../controllers/cardRequirement.controller');
const { requireAuth, authorizeRoles } = require('../middlewares/auth.middleware');

router.use(requireAuth);

// Business Admin Only
router.use(authorizeRoles('business_admin'));

router.post('/', cardRequirementController.create);
router.get('/', cardRequirementController.list);
router.get('/:requirementId', cardRequirementController.getById);
router.patch('/:requirementId', cardRequirementController.update);
router.patch('/:requirementId/activate', cardRequirementController.activate);

module.exports = router;
