import { NavLink, Route, Routes } from 'react-router-dom';
import { routes } from './modules/index.jsx';
import { SidebarTimer, TimerProvider } from './modules/worklog/timer.jsx';

export default function App() {
  const sections = [...new Set(routes.filter((r) => r.nav).map((r) => r.section))];
  return (
    <TimerProvider>
      <div className="app">
        <aside className="sidebar">
          <div className="brand"><span>♠</span> Poker Tracker</div>
          <SidebarTimer />
          <nav>
            {sections.map((section) => (
              <div key={section} className="nav-section">
                <p className="nav-title">{section}</p>
                {routes.filter((r) => r.nav && r.section === section).map((r) => (
                  <NavLink key={r.path} to={r.path} end={r.path === '/'} className="nav-link">
                    <span className="nav-icon" aria-hidden>{r.icon}</span>{r.nav}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </aside>
        <main className="content">
          <Routes>
            {routes.map((r) => <Route key={r.path} path={r.path} element={r.element} />)}
            <Route path="*" element={<p className="page muted">Page introuvable.</p>} />
          </Routes>
        </main>
      </div>
    </TimerProvider>
  );
}
