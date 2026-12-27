import React from 'react';

export default function SquadBrand({ compact = false, onHome, disabled=false }) {
  return <div className={`squad-brand${compact ? ' compact' : ''}`}>
    <button type="button" className="squad-brand-home" onClick={onHome} disabled={disabled} aria-label="Zur Startseite" title="Zur Startseite"><img src="/brand/squadhq-logo.png" alt="SquadHQ: Fußball und Teamorganisation" width="128" height="128" /></button>
    <h1>Squad<span>HQ</span></h1>
    <p>Dein Team. Deine Organisation. Dein SquadHQ.</p>
  </div>;
}
