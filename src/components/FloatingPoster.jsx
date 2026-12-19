import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'

const DISMISSED_KEY = 'filmclinic_popup_dismissed_v2'

export default function FloatingPoster() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (sessionStorage.getItem(DISMISSED_KEY)) return

    const timer = setTimeout(() => setVisible(true), 5000)
    return () => clearTimeout(timer)
  }, [])

  function close() {
    setVisible(false)
    sessionStorage.setItem(DISMISSED_KEY, '1')
  }

  if (!visible) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={close}>
      <div className="relative max-w-md w-[90%] animate-fade-in" onClick={e => e.stopPropagation()}>
        {/* Close button */}
        <button
          onClick={close}
          aria-label="Close popup"
          className="absolute -top-3 -right-3 z-10 bg-white text-navy w-8 h-8 rounded-full shadow-lg flex items-center justify-center text-lg font-bold hover:bg-gray-100 transition-colors"
        >
          &times;
        </button>

        {/* Bootcamp Cohort 3 poster */}
        <Link to="/programs/bootcamp" onClick={close}>
          <img
            src="/photos/bootcamp-cohort-3-poster.png"
            alt="Film Clinic Bootcamp Cohort 3"
            className="w-full rounded-xl shadow-2xl cursor-pointer"
          />
        </Link>
      </div>
    </div>
  )
}
