const express = require('express');
const router = express.Router();
const CustomFieldDefinition = require('../models/CustomFieldDefinition');
const School = require('../models/School');
const { requireAuth, authorizeRoles } = require('../middlewares/auth.middleware');

router.use(requireAuth);

router.get('/', authorizeRoles('business_admin'), async (req, res) => {
  try {
    const { schoolId } = req.query;
    if (!schoolId) {
      return res.status(400).json({ error: 'schoolId is required' });
    }
    
    const school = await School.findOne({ _id: schoolId, businessId: req.user.businessId });
    if (!school) {
      return res.status(403).json({ error: 'School not found or access denied' });
    }

    const fields = await CustomFieldDefinition.find({ schoolId });
    return res.status(200).json({ customFieldDefinitions: fields });
  } catch (err) {
    console.error('List custom fields error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
