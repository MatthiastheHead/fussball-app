import React, { useState } from 'react';

// Only original portraits from the authenticated roster; never external image requests.
export default function PlayerAvatar({player, className=''}) {
  const [failedPhoto, setFailedPhoto] = useState(null);
  const initials = String(player?.name || '').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase() || '•';
  const photo = typeof player?.photo === 'string' && /^data:image\/(?:jpeg|png);base64,/i.test(player.photo) ? player.photo : '';
  return photo && failedPhoto !== photo
    ? <img className={'squad-avatar '+className} src={photo} alt="" draggable="false" decoding="async" onError={()=>setFailedPhoto(photo)}/>
    : <span aria-hidden="true" className={'squad-avatar squad-avatar-fallback '+className}>{initials}</span>;
}
