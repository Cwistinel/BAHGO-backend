import { useEffect, useState } from 'react';
import './style.css';
import './script.js';

// A password box with a Show / Hide button. React re-applies an input's `type` on every keystroke,
// so the shown/hidden state has to live in React too; changing the type from outside gets undone.
function PasswordInput({ id, ...props }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="password-wrap">
      <input id={id} {...props} type={shown ? 'text' : 'password'} />
      <button type="button" className="show-pass" aria-label={shown ? 'Hide password' : 'Show password'}
        aria-controls={id} onClick={() => setShown(v => !v)}>{shown ? 'Hide' : 'Show'}</button>
    </div>
  );
}

function App() {
  useEffect(() => {
    if (typeof window.initBahgoApp === 'function') {
      window.initBahgoApp();
    }
    if (!document.getElementById('maplibre-css')) {
      const link = document.createElement('link');
      link.id = 'maplibre-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css';
      link.integrity = 'sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V';
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    }
    const loadScript = (src, integrity) => new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.integrity = integrity;
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
    const loadMapLibs = async () => {
      if (!window.maplibregl) await loadScript('https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js', 'sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj');
      if (!window.pmtiles) await loadScript('https://unpkg.com/pmtiles@3.2.1/dist/pmtiles.js', 'sha384-QfbOCebHNw8pQiPAOd2IFee2v2A5VYZxBk0+JGZ5H+3mfzVIp6zsQNkTsfGJot93');
      if (window.initTaguigMaps) window.initTaguigMaps();
    };
    loadMapLibs().catch(err => console.warn('Map libraries failed to load:', err));
  }, []);

  return (
    <>
      <section id="loginScreen" className="screen active">
        <div className="login-layout">
          <div className="login-wave-side">
            <div className="brand-center">
              <p style={{ fontSize: '1.2rem', marginBottom: '18px' }}>Welcome to</p>
              <img src="/Image/NewBahgoIcon.png" alt="Bahgo Logo" className="logo-large" />
              <h1 className="brand-title">Bahgo</h1>
              <p className="brand-desc">
                Flood Detection Monitoring System. Real-time Intelligence, Instant Response.
              </p>
            </div>
          </div>
          <div className="login-form-side">
            <div className="login-box">
              <h2>Sign in</h2>
              <p className="sub">Login to access Admin Dashboard</p>
              <form>
                <div className="field">
                  <label htmlFor="loginEmail">Email address</label>
                  <input type="email" id="loginEmail" placeholder="Enter your email" autoComplete="username" />
                  <div id="emailError" className="error-bubble" style={{ display: 'none' }} />
                </div>
                <div className="field">
                  <label htmlFor="loginPass">Password</label>
                  <PasswordInput id="loginPass" placeholder="Enter your password" autoComplete="current-password" />
                  <div id="passwordError" className="error-bubble" style={{ display: 'none' }} />
                </div>
                <p className="login-note">Forgot your password? Ask the Super User to remove and re-add your account.</p>
                <button type="submit" id="loginBtn" className="btn-login">Log in</button>
              </form>
            </div>
          </div>
        </div>
      </section>

 
      <div className="modal" id="firstLoginModal" style={{ zIndex: 10000 }}>
        <div className="modal-content" style={{ maxWidth: '420px' }}>
          <div className="modal-header">
            <h2>Set Up New Password</h2>
            <button type="button" className="modal-close" id="closeFirstLoginModal" aria-label="Close password setup">&times;</button>
          </div>
          <div style={{ padding: '20px 0' }}>
            <p style={{ fontSize: '0.9rem', color: '#6B7280', marginBottom: '16px' }}>Welcome! This is your first login. Please set a new password that only you know.</p>
            <div className="field"><label htmlFor="newPass1">New Password</label><PasswordInput id="newPass1" placeholder="At least 8 characters" autoComplete="new-password" /></div>
            <div className="field"><label htmlFor="newPass2">Confirm New Password</label><PasswordInput id="newPass2" placeholder="Confirm new password" autoComplete="new-password" /></div>
            <div id="newPassError" className="error-bubble" style={{ display: 'none', background: '#EF4444', color: '#fff', padding: '8px', borderRadius: '6px', marginTop: '8px' }} />
            <button className="btn-login" id="setNewPassBtn" style={{ marginTop: '16px' }}>Set New Password & Continue</button>
          </div>
        </div>
      </div>

      <section id="dashboardScreen" className="screen">
        <div className="dashboard-wrapper">
          <aside className="sidebar">
            <div className="user-profile">
              <div className="avatar-circle"><img src="/logo192.png" alt="User" /></div>
              <div className="user-text">
                <p style={{ fontWeight: 700, margin: 0 }} id="userName">Admin</p>
                <p style={{ fontSize: '0.75rem', color: '#888', margin: 0 }}>Admin</p>
              </div>
            </div>
            <button type="button" className="burger-btn" aria-label="Menu" aria-expanded="false">☰</button>
            <nav className="side-nav">
              <button className="nav-btn active" data-page="overview">Overview</button>
              <button className="nav-btn" data-page="detailed">Detailed List</button>
              <button className="nav-btn" data-page="mapView">Map</button>
            </nav>
            <div style={{ marginTop: 'auto', paddingBottom: '20px' }}>
              <button className="nav-btn" data-page="settings">Settings</button>
              <button className="nav-btn" id="logoutBtn">Logout</button>
            </div>
          </aside>

          <main className="content-area">
            <header className="dash-header">
              <div className="dash-header-left">
                <img src="/Image/NewBahgoIcon.png" alt="Logo" />
                <div>
                  <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Flood Detection System</h1>
                  <p style={{ fontSize: '0.9rem', opacity: 0.8 }}>Monitoring Dashboard</p>
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '0.85rem', fontWeight: 600 }}>
                <span id="currentDate">November 31, 2025</span><br />
                <span id="currentTime">08:00:00 am</span>
              </div>
            </header>

            <div id="overview" className="page-content active">
              <div className="status-grid">
                <div className="card critical">
                  <div className="card-left">
                    <span className="card-label">Critical</span>
                    <span className="card-value" id="criticalCount">0</span>
                  </div>
                  <div className="card-icon"><img src="/Image/critical.png" alt="Critical" style={{ width: '80%', height: '80%', objectFit: 'contain', margin: 'auto' }} /></div>
                </div>
                <div className="card warning">
                  <div className="card-left">
                    <span className="card-label">Warning</span>
                    <span className="card-value" id="warningCount">0</span>
                  </div>
                  <div className="card-icon"><img src="/Image/warning.png" alt="Warning" style={{ width: '80%', height: '80%', objectFit: 'contain', margin: 'auto' }} /></div>
                </div>
                <div className="card normal">
                  <div className="card-left">
                    <span className="card-label">Normal</span>
                    <span className="card-value" id="normalCount">0</span>
                  </div>
                  <div className="card-icon"><img src="/Image/normal.png" alt="Normal" style={{ width: '80%', height: '80%', objectFit: 'contain', margin: 'auto' }} /></div>
                </div>
                <div className="card device-status">
                  <div style={{ width: '100%' }}>
                    <p className="card-label" style={{ marginBottom: '10px' }}>Device Status</p>
                    <div className="device-row" style={{ marginBottom: '8px' }}>
                      <span>☑ Active</span>
                      <span id="activeCount">0</span>
                    </div>
                    <div className="device-row">
                      <span>☒ Offline</span>
                      <span id="offlineCount">0</span>
                    </div>
                    <p className="device-note" id="offlineRiskNote"></p>
                  </div>
                </div>
              </div>
              <h3 style={{ marginBottom: '20px', fontWeight: 700 }}>All Monitoring Stations</h3>
              <div className="station-grid" id="stationGrid" />
            </div>

            <div id="detailed" className="page-content">
              <h2 style={{ marginBottom: '25px', fontWeight: 700 }}>Detailed Station List</h2>
              <div className="search-bar"><input type="text" id="searchInput" placeholder="Search by station name..." /></div>
              <div className="data-table"><table><thead><tr><th data-sort="status">Status</th><th data-sort="name">Station Name</th><th data-sort="level">Water Level</th><th data-sort="next">Next Flood Level</th><th data-sort="rain">Rain</th><th data-sort="rise">Rise Rate (15 min)</th><th data-sort="sensor">Sensor</th><th data-sort="updated">Last Updated</th></tr></thead><tbody id="stationTableBody" /></table></div>
            </div>

            <div id="mapView" className="page-content">
              <h2 style={{ marginBottom: '25px', fontWeight: 700 }}>Palar Village - Flood Monitoring Map</h2>
              <div className="settings-section">
                <h3>Live Map</h3>
                <div id="taguigMap" style={{ height: '500px', width: '100%', borderRadius: '16px', border: '1px solid #E2E8F0', zIndex: 1 }}></div>
              </div>
            </div>

            <div id="settings" className="page-content">
              <h2 style={{ marginBottom: '25px', fontWeight: 700 }}>Settings</h2>
              <div className="settings-section">
                <h3>User Profile</h3>
                <div className="avatar-upload">
                  <div className="avatar-circle avatar-large"><img src="/logo192.png" alt="Profile" /></div>
                  <div className="avatar-actions">
                    <button type="button" className="photo-btn" id="changePhotoBtn">Change Photo</button>
                    <button type="button" className="photo-remove" id="removePhotoBtn">Remove photo</button>
                    <span className="photo-hint">JPG or PNG. It is cropped to a square.</span>
                    <input type="file" id="photoInput" accept="image/*" style={{ display: 'none' }} />
                  </div>
                </div>
                <div className="field"><label htmlFor="settingsName">Display Name</label><input type="text" id="settingsName" defaultValue="Admin" /></div>
                <button className="btn-login" style={{ width: 'auto', padding: '12px 30px', marginTop: 0 }} id="saveProfile">Save Name</button>
                <dl className="readonly-info">
                  <dt>Email</dt><dd id="settingsEmail">admin@bahgo.com</dd>
                  <dt>Role</dt><dd>Admin</dd>
                </dl>
              </div>
              <div className="settings-section">
                <h3>Notifications</h3>
                <p className="section-note">Alert emails go to every Admin and Super User. They can't be turned off per person yet.</p>
                <ul className="notify-list">
                  <li><b>Critical</b>: water above 60 cm, sent immediately</li>
                  <li><b>Warning</b>: water above 30 cm, at most every 30 minutes</li>
                  <li><b>Offline</b>: a station stops reporting for 2 minutes, with a reminder every 6 hours</li>
                  <li><b>Back online</b>: a station starts reporting again</li>
                </ul>
              </div>
            </div>
          </main>
        </div>
      </section>

      <section id="superUserScreen" className="screen">
        <div className="dashboard-wrapper">
          <aside className="sidebar">
            <div className="user-profile">
              <div className="avatar-circle"><img src="/logo192.png" alt="User" /></div>
              <div className="user-text">
                <p style={{ fontWeight: 700, margin: 0 }} id="superUserName">Kayekaye</p>
                <p style={{ fontSize: '0.75rem', color: '#888', margin: 0 }}>Super User</p>
              </div>
            </div>
            <button type="button" className="burger-btn" aria-label="Menu" aria-expanded="false">☰</button>
            <nav className="side-nav">
              <button className="nav-btn active" data-page="superOverview">Overview</button>
              <button className="nav-btn" data-page="superStations">Detailed List</button>
              <button className="nav-btn" data-page="superMapView">Map</button>
              <button className="nav-btn" data-page="superUsers">User Management</button>
            </nav>
            <div style={{ marginTop: 'auto', paddingBottom: '20px' }}>
              <button className="nav-btn" data-page="superDeploy">Settings</button>
              <button className="nav-btn" id="superLogoutBtn">Logout</button>
            </div>
          </aside>
          <main className="content-area">
            <header className="dash-header">
              <div className="dash-header-left">
                <img src="/Image/NewBahgoIcon.png" alt="Logo" />
                <div>
                  <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Flood Detection System</h1>
                  <p style={{ fontSize: '0.9rem', opacity: 0.8 }}>Monitoring Dashboard</p>
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '0.85rem', fontWeight: 600 }}>
                <span id="superCurrentDate">November 31, 2025</span><br />
                <span id="superCurrentTime">08:00:00 am</span>
              </div>
            </header>
            <div id="superOverview" className="page-content active">
              <div className="status-grid">
                <div className="card critical"><div className="card-left"><span className="card-label">Critical</span><span className="card-value" id="superCriticalCount">0</span></div><div className="card-icon"><img src="/Image/critical.png" alt="Critical" style={{ width: '80%', height: '80%', objectFit: 'contain', margin: 'auto' }} /></div></div>
                <div className="card warning"><div className="card-left"><span className="card-label">Warning</span><span className="card-value" id="superWarningCount">0</span></div><div className="card-icon"><img src="/Image/warning.png" alt="Warning" style={{ width: '80%', height: '80%', objectFit: 'contain', margin: 'auto' }} /></div></div>
                <div className="card normal"><div className="card-left"><span className="card-label">Normal</span><span className="card-value" id="superNormalCount">0</span></div><div className="card-icon"><img src="/Image/normal.png" alt="Normal" style={{ width: '80%', height: '80%', objectFit: 'contain', margin: 'auto' }} /></div></div>
                <div className="card device-status"><div style={{ width: '100%' }}><p className="card-label" style={{ marginBottom: '10px' }}>Device Status</p><div className="device-row" style={{ marginBottom: '8px' }}><span>☑ Active</span><span id="superActiveCount">0</span></div><div className="device-row"><span>☒ Offline</span><span id="superOfflineCount">0</span></div><p className="device-note" id="superOfflineRiskNote"></p></div></div>
              </div>
              <h3 style={{ marginBottom: '20px', fontWeight: 700 }}>All Monitoring Stations</h3>
              <div className="station-grid" id="superStationGrid" />
            </div>
            <div id="superStations" className="page-content">
              <h2 style={{ marginBottom: '25px', fontWeight: 700 }}>Detailed Station List</h2>
              <div className="search-bar"><input type="text" id="superSearchInput" placeholder="Search by station name..." /></div>
              <div className="data-table"><table><thead><tr><th data-sort="status">Status</th><th data-sort="name">Station Name</th><th data-sort="level">Water Level</th><th data-sort="next">Next Flood Level</th><th data-sort="rain">Rain</th><th data-sort="rise">Rise Rate (15 min)</th><th data-sort="sensor">Sensor</th><th data-sort="updated">Last Updated</th></tr></thead><tbody id="superStationTableBody" /></table></div>
            </div>
            <div id="superMapView" className="page-content">
              <h2 style={{ marginBottom: '25px', fontWeight: 700 }}>Palar Village - Flood Monitoring Map</h2>
              <div className="settings-section">
                <h3>Live Map</h3>
                <div id="superTaguigMap" style={{ height: '500px', width: '100%', borderRadius: '16px', border: '1px solid #E2E8F0', zIndex: 1 }}></div>
              </div>
            </div>
            <div id="superUsers" className="page-content">
              <h2 style={{ marginBottom: '25px', fontWeight: 700 }}>User Management</h2>
              <div className="settings-section">
                <h3>Add New Admin</h3>
                <p style={{ fontSize: '0.85rem', color: '#6B7280', marginBottom: '14px' }}>Create admin with temp password. On first login, admin will set new password only he/she knows.</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '12px', alignItems: 'end' }}>
                  <div className="field" style={{ margin: 0 }}><label htmlFor="newAdminEmail">Admin Email</label><input type="email" id="newAdminEmail" placeholder="newadmin@bahgo.com" /></div>
                  <div className="field" style={{ margin: 0 }}><label htmlFor="newAdminTempPass">Temp Password</label><PasswordInput id="newAdminTempPass" placeholder="At least 8 characters" autoComplete="new-password" /></div>
                  <button className="btn-login" id="addAdminBtn" style={{ width: 'auto', padding: '12px 20px' }}>Add Admin</button>
                </div>
                <div id="addAdminError" className="error-bubble" style={{ display: 'none', background: '#EF4444', color: '#fff', padding: '8px', borderRadius: '6px', marginTop: '10px' }} />
              </div>
              <div className="settings-section">
                <h3>System Users</h3>
                <div className="data-table" style={{ marginTop: '0' }}>
                  <table><thead><tr><th>Email</th><th>Role</th><th>Last Login</th><th>Status</th><th>Action</th></tr></thead><tbody id="adminUsersTableBody"></tbody></table>
                </div>
              </div>
            </div>
            <div id="superDeploy" className="page-content">
              <h2 style={{ marginBottom: '25px', fontWeight: 700 }}>Settings</h2>
              <div className="settings-section">
                <h3>User Profile</h3>
                <div className="avatar-upload">
                  <div className="avatar-circle avatar-large"><img src="/logo192.png" alt="Profile" /></div>
                  <div className="avatar-actions">
                    <button type="button" className="photo-btn" id="superChangePhotoBtn">Change Photo</button>
                    <button type="button" className="photo-remove" id="superRemovePhotoBtn">Remove photo</button>
                    <span className="photo-hint">JPG or PNG. It is cropped to a square.</span>
                    <input type="file" id="superPhotoInput" accept="image/*" style={{ display: 'none' }} />
                  </div>
                </div>
                <div className="field"><label htmlFor="superSettingsName">Display Name</label><input type="text" id="superSettingsName" defaultValue="Admin" /></div>
                <button className="btn-login" style={{ width: 'auto', padding: '12px 30px', marginTop: 0 }} id="saveSuperProfile">Save Name</button>
                <dl className="readonly-info">
                  <dt>Email</dt><dd id="superSettingsEmail">admin@bahgo.com</dd>
                  <dt>Role</dt><dd>Super User</dd>
                </dl>
              </div>
              <div className="settings-section">
                <h3>Notifications</h3>
                <p className="section-note">Alert emails go to every Admin and Super User. They can't be turned off per person yet.</p>
                <ul className="notify-list">
                  <li><b>Critical</b>: water above 60 cm, sent immediately</li>
                  <li><b>Warning</b>: water above 30 cm, at most every 30 minutes</li>
                  <li><b>Offline</b>: a station stops reporting for 2 minutes, with a reminder every 6 hours</li>
                  <li><b>Back online</b>: a station starts reporting again</li>
                </ul>
              </div>
            </div>
          </main>
        </div>
      </section>

      <div className="modal" id="stationModal">
        <div className="modal-content">
          <div className="modal-header"><h2 id="modalTitle">Station Details</h2><button className="modal-close" data-action="close-modal">&times;</button></div>
          <div id="modalBody" />
          <div className="chart-container"><canvas id="stationChart" /></div>
        </div>
      </div>
    </>
  );
}
export default App;