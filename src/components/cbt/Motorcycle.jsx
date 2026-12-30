'use client'

import { useState } from 'react'
import { controls } from '@/lib/cbt-learning'

/** Where each control's button sits, in the picture's own units (0 to 1000 across, 0 to 720 down). */
const SPOTS = {
  mirrors: [130, 74],
  clutch: [120, 186],
  lights: [277, 200],
  indicators: [277, 272],
  horn: [277, 344],
  instruments: [500, 140],
  ignition: [500, 296],
  'engine-stop': [723, 222],
  starter: [723, 322],
  'front-brake': [880, 186],
  throttle: [875, 274],
  'gear-lever': [150, 520],
  'rear-brake': [850, 520],
}

/** Parts of the picture to look at more closely: x, y, width, height. */
const VIEWS = {
  all: { label: 'Whole bike', box: [0, 0, 1000, 720] },
  left: { label: 'Left hand', box: [0, 130, 400, 288] },
  right: { label: 'Right hand', box: [600, 130, 400, 288] },
  middle: { label: 'Instruments', box: [300, 50, 400, 288] },
  feet: { label: 'Feet', box: [0, 0, 1000, 720], split: true },
}
const FEET = { left: [40, 420, 280, 270], right: [680, 420, 280, 270] }

/**
 * A generic geared 125cc motorcycle from the rider's seat, drawn as one SVG, with a button on each
 * control. Tapping the control itself works too. `active` moves that control, to show what it does.
 * @param {object} props
 * @param {string | null} props.selected
 * @param {(id: string) => void} [props.onPick] leave out for a picture that can't be tapped
 * @param {string | null} [props.active] the control being shown working
 * @param {Set<string>} [props.explored]
 * @param {boolean} [props.quiz] name buttons by where they are, not by what they are
 * @param {string} [props.right] after a tap question: the right control
 * @param {string} [props.wrong] and the wrong one tapped
 */
export default function Motorcycle({ selected, onPick, active = null, explored, quiz = false, right, wrong }) {
  const [picked, setView] = useState('all')
  const view = right ? 'all' : picked // the answer may be outside the part they were looking at
  const boxes = view === 'feet' ? [FEET.left, FEET.right] : [VIEWS[view].box]
  return (
    <div className="moto">
      <div className="moto__views" role="group" aria-label="Look closer">
        {Object.entries(VIEWS).map(([id, { label }]) => (
          <button key={id} type="button" className="moto__view" aria-pressed={view === id} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className={`moto__frames${boxes.length > 1 ? ' moto__frames--split' : ''}${view === 'all' ? '' : ' moto__frames--close'}`}>
        {boxes.map((box) => (
          <div className="moto__frame" key={box.join()} style={{ aspectRatio: `${box[2]} / ${box[3]}` }}>
            <Drawing box={box} active={active} onPick={onPick} />
            {controls.map(({ id, name, where }) => {
              const [x, y] = SPOTS[id]
              const left = ((x - box[0]) / box[2]) * 100
              const top = ((y - box[1]) / box[3]) * 100
              if (left < 0 || left > 100 || top < 0 || top > 100) return null
              const state = [
                selected === id && !right ? 'moto__spot--selected' : '',
                explored?.has(id) ? 'moto__spot--explored' : '',
                right === id ? 'moto__spot--right' : '',
                wrong === id ? 'moto__spot--wrong' : '',
              ]
              return (
                <button
                  key={id}
                  type="button"
                  className={`moto__spot ${state.join(' ')}`}
                  style={{ insetInlineStart: `${left}%`, insetBlockStart: `${top}%` }}
                  aria-pressed={selected === id}
                  aria-label={quiz ? where : `${name}${explored?.has(id) ? ' (explored)' : ''}`}
                  data-control={id}
                  disabled={!onPick}
                  onClick={() => onPick(id)}
                />
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

/** A lever, with a wide invisible line over it so it's easy to tap. */
function Lever({ d }) {
  return (
    <>
      <path className="moto-hit" d={d} />
      <path className="moto-steel-line" d={d} />
    </>
  )
}

function Drawing({ box, active, onPick }) {
  const part = (id) => ({
    className: `moto-part moto-part--${id}${active === id ? ' is-active' : ''}`,
    onClick: onPick ? () => onPick(id) : undefined,
  })
  return (
    <svg className={`moto__svg${active ? ` moto--${active}` : ''}`} viewBox={box.join(' ')} aria-hidden="true" focusable="false">
      {/* Frame, seat and tank */}
      <path className="moto-dark" d="M352 418 L648 418 L700 720 L300 720 Z" />
      <path className="moto-tank" d="M392 352 Q500 318 608 352 Q672 470 636 640 Q500 690 364 640 Q328 470 392 352 Z" />
      <path className="moto-tank-shine" d="M414 372 Q440 356 470 352 Q430 470 440 622 Q410 616 392 606 Q372 470 414 372 Z" />
      <circle className="moto-steel" cx="500" cy="440" r="34" />
      <circle className="moto-dark" cx="500" cy="440" r="22" />
      <path className="moto-seat" d="M360 664 Q500 708 640 664 L662 720 L338 720 Z" />

      {/* Handlebar */}
      <path className="moto-bar" d="M200 276 L330 280 Q380 300 430 318 L570 318 Q620 300 670 280 L800 276" />
      <rect className="moto-block" x="420" y="296" width="160" height="42" rx="10" />

      <g {...part('mirrors')}>
        <path className="moto-stalk" d="M262 232 L214 120" />
        <path className="moto-stalk" d="M738 232 L786 120" />
        <path className="moto-dark" d="M44 34 Q140 12 232 44 Q236 92 204 122 Q120 132 58 108 Q40 72 44 34 Z" />
        <path className="moto-glass" d="M58 46 Q140 28 218 54 Q220 88 196 110 Q122 118 70 98 Q56 72 58 46 Z" />
        <path className="moto-dark" d="M956 34 Q860 12 768 44 Q764 92 796 122 Q880 132 942 108 Q960 72 956 34 Z" />
        <path className="moto-glass" d="M942 46 Q860 28 782 54 Q780 88 804 110 Q878 118 930 98 Q944 72 942 46 Z" />
      </g>

      {/* Left hand */}
      <rect className="moto-grip" x="38" y="250" width="186" height="50" rx="16" />
      <path className="moto-ribs" d="M62 256 V294 M84 256 V294 M106 256 V294 M128 256 V294 M150 256 V294 M172 256 V294 M194 256 V294" />
      <rect className="moto-block" x="230" y="166" width="94" height="212" rx="16" />
      <g {...part('clutch')}>
        <Lever d="M262 196 L232 190 Q140 176 44 188" />
      </g>
      <g {...part('lights')}>
        <rect className="moto-switch" x="247" y="180" width="60" height="40" rx="8" />
        <path className="moto-switch-mark" d="M283 190 a10 10 0 0 1 0 20 Z M276 193 H262 M276 200 H260 M276 207 H262" />
      </g>
      <g {...part('indicators')}>
        <rect className="moto-switch" x="243" y="252" width="68" height="40" rx="8" />
        <path className="moto-switch-mark" d="M259 264 L250 272 L259 280 M295 264 L304 272 L295 280" />
        <circle className="moto-slider" cx="277" cy="272" r="12" />
      </g>
      <g {...part('horn')}>
        <circle className="moto-switch" cx="277" cy="344" r="23" />
        <path className="moto-switch-mark" d="M266 340 H272 L284 332 V356 L272 348 H266 Z" />
        <path className="moto-sound" d="M330 328 Q342 344 330 360 M346 318 Q364 344 346 370 M362 308 Q386 344 362 380" />
      </g>

      {/* Right hand */}
      <g {...part('throttle')}>
        <rect className="moto-grip" x="776" y="250" width="186" height="50" rx="16" />
        <path className="moto-ribs" d="M806 256 V294 M828 256 V294 M850 256 V294 M872 256 V294 M894 256 V294 M916 256 V294 M938 256 V294" />
        <rect className="moto-throttle-mark" x="790" y="258" width="160" height="6" rx="3" />
      </g>
      <rect className="moto-block" x="676" y="166" width="94" height="212" rx="16" />
      <g {...part('front-brake')}>
        <Lever d="M738 196 L768 190 Q860 176 956 188" />
      </g>
      <g {...part('engine-stop')}>
        <rect className="moto-switch" x="689" y="196" width="68" height="52" rx="8" />
        <rect className="moto-stop" x="694" y="201" width="30" height="42" rx="6" />
      </g>
      <g {...part('starter')}>
        <rect className="moto-switch" x="693" y="298" width="60" height="48" rx="10" />
        <path className="moto-switch-mark" d="M735 314 A14 14 0 1 0 737 326 M737 308 V317 H728 M726 315 L719 324 H727 L721 333" />
      </g>

      {/* Instruments and ignition */}
      <g {...part('instruments')}>
        <rect className="moto-block" x="376" y="58" width="248" height="186" rx="24" />
        <rect className="moto-screen" x="392" y="74" width="216" height="154" rx="14" />
        <g className="moto-dash">
          <text className="moto-speed" x="500" y="162" textAnchor="middle">0</text>
          <text className="moto-unit" x="500" y="184" textAnchor="middle">mph</text>
          <text className="moto-neutral" x="420" y="112" textAnchor="middle">N</text>
          <text className="moto-gear" x="420" y="112" textAnchor="middle">1</text>
          <path className="moto-tell moto-tell--signal" d="M472 90 L456 102 L472 114 V107 H484 V97 H472 Z" />
          <path className="moto-tell moto-tell--signal-right" d="M528 90 L544 102 L528 114 V107 H516 V97 H528 Z" />
          <path className="moto-tell moto-tell--beam" d="M584 90 a12 12 0 0 1 0 24 Z M578 94 H562 M578 102 H560 M578 110 H562" />
          <rect className="moto-rev-track" x="412" y="204" width="176" height="10" rx="5" />
          <rect className="moto-rev" x="412" y="204" width="176" height="10" rx="5" />
        </g>
      </g>
      <g {...part('ignition')}>
        <circle className="moto-steel" cx="500" cy="296" r="30" />
        <circle className="moto-dark" cx="500" cy="296" r="22" />
        <rect className="moto-key" x="495" y="277" width="10" height="38" rx="4" />
      </g>

      {/* Feet */}
      <path className="moto-engine" d="M322 440 L286 470 L278 640 L330 676 Z" />
      <path className="moto-engine" d="M678 440 L714 470 L722 640 L670 676 Z" />
      <rect className="moto-grip" x="92" y="608" width="190" height="34" rx="10" />
      <rect className="moto-grip" x="718" y="608" width="190" height="34" rx="10" />
      <g {...part('gear-lever')}>
        <Lever d="M276 566 L196 524 L130 520" />
        <rect className="moto-pad" x="100" y="503" width="84" height="34" rx="12" />
      </g>
      <g {...part('rear-brake')}>
        <Lever d="M724 566 L804 524 L870 520" />
        <rect className="moto-pad" x="806" y="500" width="96" height="40" rx="8" />
      </g>
      <text className="moto-caption" x="187" y="676" textAnchor="middle">Left foot</text>
      <text className="moto-caption" x="813" y="676" textAnchor="middle">Right foot</text>
    </svg>
  )
}
