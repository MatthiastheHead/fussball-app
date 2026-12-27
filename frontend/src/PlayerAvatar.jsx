import React from 'react';
export default function PlayerAvatar({player, className=''}) {
  const initials = String(player?.name || '').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase() || '•';
  return player?.photo ? <img className={'squad-avatar '+className} src={player.photo} alt="" draggable="false" /> : <span aria-hidden="true" className={'squad-avatar squad-avatar-fallback '+className}>{initials}</span>;
}
