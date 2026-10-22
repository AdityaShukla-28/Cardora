import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { cardRequirementService } from '../../services/cardRequirement.service';
import { schoolService } from '../../services/school.service';

export const CardRequirementsList = () => {
  const [schools, setSchools] = useState([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState('');
  const [requirements, setRequirements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const fetchSchools = async () => {
      try {
        const res = await schoolService.list();
        setSchools(res.schools);
      } catch (err) {
        setError(err.message || 'Failed to fetch schools');
      } finally {
        setLoading(false);
      }
    };
    fetchSchools();
  }, []);

  useEffect(() => {
    const fetchRequirements = async () => {
      if (!selectedSchoolId) {
        setRequirements([]);
        return;
      }
      setLoading(true);
      try {
        const res = await cardRequirementService.list(selectedSchoolId);
        setRequirements(res.requirements);
        setError('');
      } catch (err) {
        setError(err.message || 'Failed to fetch requirements');
      } finally {
        setLoading(false);
      }
    };
    fetchRequirements();
  }, [selectedSchoolId]);

  const handleActivate = async (reqId) => {
    try {
      await cardRequirementService.activate(reqId);
      
      // Refresh the list to let the backend serve the source of truth
      setLoading(true);
      const res = await cardRequirementService.list(selectedSchoolId);
      setRequirements(res.requirements);
      setLoading(false);
    } catch (err) {
      setError(err.message || 'Failed to activate requirement.');
    }
  };

  if (loading && schools.length === 0) return <div>Loading...</div>;

  const activeReq = requirements.find(r => r.status === 'active');
  const archivedReqs = requirements.filter(r => r.status === 'archived');

  return (
    <div>
      <div className="page-header">
        <h1>Card Requirements</h1>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="form-group">
          <label>Select School</label>
          <select 
            value={selectedSchoolId} 
            onChange={(e) => setSelectedSchoolId(e.target.value)}
          >
            <option value="">-- Select a School --</option>
            {schools.map(s => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {selectedSchoolId && (
        <>
          <div className="page-header" style={{ marginTop: '30px' }}>
            <h2>Active Requirement</h2>
            {!activeReq && (
              <button 
                className="btn" 
                onClick={() => navigate(`/ba/card-requirements/new?schoolId=${selectedSchoolId}`)}
              >
                Create New Requirement
              </button>
            )}
          </div>

          <div className="card">
            {activeReq ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3>{activeReq.name}</h3>
                  <span className="badge badge-active">ACTIVE</span>
                  <p>{activeReq.requiredFields?.length || 0} fields configured</p>
                </div>
                <div>
                  <button className="btn-small" onClick={() => navigate(`/ba/card-requirements/${activeReq._id}/edit`)}>Edit</button>
                </div>
              </div>
            ) : (
              <p>No active requirement for this school.</p>
            )}
          </div>

          <h2 style={{ marginTop: '30px' }}>Archived Requirements</h2>
          {archivedReqs.length > 0 ? (
            archivedReqs.map(req => (
              <div key={req._id} className="card" style={{ marginTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4>{req.name}</h4>
                  <span className="badge badge-inactive">ARCHIVED</span>
                  <p>{req.requiredFields?.length || 0} fields configured</p>
                </div>
                <div>
                  <button className="btn-small" onClick={() => navigate(`/ba/card-requirements/${req._id}/edit`)}>Edit</button>
                  <button className="btn-small" style={{ marginLeft: '10px' }} onClick={() => handleActivate(req._id)}>Activate</button>
                </div>
              </div>
            ))
          ) : (
            <p>No archived requirements.</p>
          )}
        </>
      )}
    </div>
  );
};
