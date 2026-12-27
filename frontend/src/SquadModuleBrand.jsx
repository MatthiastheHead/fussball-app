import React from 'react';

// A persistent, consistent navigation bar above every module's own heading.
export default function SquadModuleBrand({onHome,onBack=onHome,disabled=false,backLabel='Zurück'}) {
  return <nav className="squad-module-nav" aria-label="Seitennavigation">
    <button type="button" className="squad-nav-back" onClick={onBack} disabled={disabled||!onBack} aria-label={backLabel}><span aria-hidden="true">‹</span> Zurück</button>
    <button type="button" className="squad-module-brand" aria-label="Zur SquadHQ-Startseite" title="Zur Startseite" onClick={onHome} disabled={disabled||!onHome}>
      <img src="/brand/squadhq-logo.png" alt="" width="44" height="44" />
      <span>Squad<strong>HQ</strong></span>
    </button>
  </nav>;
}
