import { setWallpaper, useWallpaper } from '../lib/wallpaper'
import { Icon } from './Icon'
import { WALLPAPERS, wallpaperUrl } from './photos'

/** Ρυθμίσεις → Φόντο: what the home screen's glass stands on, chosen from small previews. */
export default function WallpaperPicker() {
  const current = useWallpaper()
  return (
    <section className="card wallpaper-card">
      <div className="wallpapers" role="radiogroup" aria-label="Φόντο αρχικής">
        {WALLPAPERS.map((w) => {
          const on = current === w.id
          return (
            <button
              key={w.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={on ? 'wallpaper is-on' : 'wallpaper'}
              onClick={() => setWallpaper(w.id)}
            >
              <span
                className={w.id === 'none' ? 'wallpaper-thumb is-none' : 'wallpaper-thumb'}
                style={w.id === 'none' ? undefined : { backgroundImage: `url("${wallpaperUrl(w.id)}")` }}
              >
                {on && <Icon name="check" size={16} />}
              </span>
              <span className="wallpaper-name">{w.label}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
