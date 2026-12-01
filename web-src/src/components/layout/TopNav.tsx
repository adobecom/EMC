/* 
* <license header>
*/

import React from 'react'
import { NavLink } from 'react-router-dom'
import { Button, Text } from '@react-spectrum/s2'
import { style } from '@react-spectrum/s2/style' with { type: 'macro' }
import { IMS } from '../../types'
import { UserPanel } from '../user'
import { DevTokenButton } from '../dev'
import { STICKY_GNAV_STYLES } from '../../styles/designSystem'
import { useAuth } from '../../contexts/AuthContext'
import { useHasPermission } from '../../hooks'
import { useGroup } from '../../contexts/GroupContext'
import { useAttendeeDashboardAccess } from '../../hooks/useAttendeeDashboardAccess'

interface TopNavProps {
  ims: IMS
}

const TopNav: React.FC<TopNavProps> = ({ ims }) => {
  const { isAuthenticated, isLoading, signIn, authMode } = useAuth()
  const { isLoading: isGroupLoading, activeGroup } = useGroup()
  const canReadEvents = useHasPermission('event', 'read')
  const { canViewDashboard: canReadRegistrations } = useAttendeeDashboardAccess()
  const canReadSeries = useHasPermission('series', 'read')
  const canReadConfig = useHasPermission('config', 'read')
  // Dashboards is open to any admin with read access to events or series —
  // content within it is already scoped server-side per the active group
  // (x-adobe-esp-group-id), so series-scoped admins see only their own data.
  // A separate '*'/'*' check inside the feature still gates platform-wide-only
  // data sources (e.g. platformUsers) that aren't scoped by the server.
  const canReadDashboards = canReadEvents || canReadSeries

  // Hide all tabs until a group is selected (loading done and activeGroup set)
  const showNav = !isGroupLoading && activeGroup !== null

  // Only show the standalone sign-in button when:
  //   - Running in standalone mode (not the ExC Shell)
  //   - Not yet authenticated
  //   - Not in the middle of initializing auth
  const showSignIn = authMode === 'standalone' && !isAuthenticated && !isLoading

  /** Background from `.top-nav` in index.css (`var(--s2-container-bg)`) for theme sync */
  const barClass = style({
    paddingX: 24,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderColor: 'gray-300',
  })

  return (
    <div
      className={`${barClass} top-nav no-print`}
      style={STICKY_GNAV_STYLES}
    >
      <div
        className={style({
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 56,
        })}
      >
        {/* Left: Logo + nav tabs (grouped). gap 16px = SPACING.MD (literal required for S2 style macro). */}
        <div
          className={style({
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 16,
            minWidth: 0,
          })}
        >
          <div>
            <a href="/">
              <svg 
                xmlns="http://www.w3.org/2000/svg" 
                viewBox="0 0 64.57 35"
                width="80"
                height="auto"
                style={{ display: 'block' }}
              >
                <path 
                  fill="#eb1000" 
                  d="M6.27,10.22h4.39l6.2,14.94h-4.64l-3.92-9.92-2.59,6.51h3.08l1.23,3.41H0l6.27-14.94ZM22.03,13.32c.45,0,.94.04,1.43.16v-3.7h3.88v14.72c-.89.4-2.81.89-4.73.89-3.48,0-6.47-1.98-6.47-5.93s2.88-6.13,5.89-6.13ZM22.52,22.19c.36,0,.65-.07.94-.16v-5.42c-.29-.11-.58-.16-.96-.16-1.27,0-2.45.94-2.45,2.92s1.2,2.81,2.47,2.81ZM34.25,13.32c3.23,0,5.98,2.18,5.98,6.02s-2.74,6.02-5.98,6.02-6-2.18-6-6.02,2.72-6.02,6-6.02ZM34.25,22.13c1.11,0,2.14-.89,2.14-2.79s-1.03-2.79-2.14-2.79-2.12.89-2.12,2.79.96,2.79,2.12,2.79ZM41.16,9.78h3.9v3.7c.47-.09.96-.16,1.45-.16,3.03,0,5.84,1.98,5.84,5.86,0,4.1-2.99,6.18-6.53,6.18-1.52,0-3.46-.31-4.66-.87v-14.72ZM45.91,22.17c1.34,0,2.56-.96,2.56-2.94,0-1.85-1.2-2.72-2.5-2.72-.36,0-.65.04-.91.16v5.35c.22.09.51.16.85.16ZM58.97,13.32c2.92,0,5.6,1.87,5.6,5.64,0,.51-.02,1-.09,1.49h-7.27c.4,1.32,1.56,1.94,3.01,1.94,1.18,0,2.27-.29,3.5-.82v2.97c-1.14.58-2.5.82-3.9.82-3.7,0-6.58-2.23-6.58-6.02s2.61-6.02,5.73-6.02ZM60.93,18.02c-.2-1.27-1.05-1.78-1.92-1.78s-1.58.54-1.87,1.78h3.79Z"
                />
              </svg>
            </a>
          </div>

          {showNav && (
          <div
            className={`${style({ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 0 })} nav-links`}
          >
            <NavLink
              className={({ isActive }) => `nav-link ${isActive ? 'is-selected' : ''}`}
              end
              to="/"
            >
              <Text>Home</Text>
            </NavLink>
            <NavLink
              className={({ isActive }) => `nav-link ${isActive ? 'is-selected' : ''}`}
              to="/overview"
            >
              <Text>Overview</Text>
            </NavLink>
            {canReadEvents && (
              <NavLink
                className={({ isActive }) => `nav-link ${isActive ? 'is-selected' : ''}`}
                to="/events"
              >
                <Text>Events</Text>
              </NavLink>
            )}
            {canReadRegistrations && (
              <NavLink
                className={({ isActive }) => `nav-link ${isActive ? 'is-selected' : ''}`}
                to="/registrations"
              >
                <Text>Registrations</Text>
              </NavLink>
            )}
            {canReadEvents && (
              <NavLink
                className={({ isActive }) => `nav-link ${isActive ? 'is-selected' : ''}`}
                to="/speakers"
              >
                <Text>Speakers</Text>
              </NavLink>
            )}
            {canReadSeries && (
              <NavLink
                className={({ isActive }) => `nav-link ${isActive ? 'is-selected' : ''}`}
                to="/series"
              >
                <Text>Series</Text>
              </NavLink>
            )}
            {canReadConfig && (
              <NavLink
                className={({ isActive }) => `nav-link ${isActive ? 'is-selected' : ''}`}
                to="/configs"
              >
                <Text>Configs</Text>
              </NavLink>
            )}
            {canReadDashboards && (
              <NavLink
                className={({ isActive }) => `nav-link ${isActive ? 'is-selected' : ''}`}
                to="/dashboards"
              >
                <Text>Dashboards</Text>
              </NavLink>
            )}
            <NavLink
              className={({ isActive }) => `nav-link ${isActive ? 'is-selected' : ''}`}
              to="/about"
            >
              <Text>About</Text>
            </NavLink>
          </div>
          )}
        </div>

        {/* Right: Auth controls + User Panel */}
        <div className={style({ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 12 })}>
          {/* Dev token fallback — localhost only */}
          <DevTokenButton />

          {showSignIn ? (
            /* Standalone mode, not signed in: show a Sign In button */
            (<Button
              variant="accent"
              onPress={signIn}
            >
              Sign In
            </Button>)
          ) : (
            /* Signed in (either mode): show user panel */
            (!isLoading && <UserPanel ims={ims} compact />)
          )}
        </div>
      </div>
    </div>
  )
}

export default TopNav
