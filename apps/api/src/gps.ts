/**
 * Calculates distance in meters between two GPS coordinates using the Haversine formula.
 */
export function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3 // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180
  const phi2 = (lat2 * Math.PI) / 180
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180

  const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

  return Math.round(R * c)
}

export interface GpsValidationResult {
  valid: boolean
  distanceMeters: number | null
  error?: string
  code?: 'GPS_REQUIRED' | 'GPS_OUT_OF_RANGE' | 'INVALID_COORDINATES'
}

export function validateMeetingGps(
  meeting: { require_gps?: number | boolean | null; lat?: number | null; lng?: number | null; radius_meters?: number | null },
  userLat?: number | null,
  userLng?: number | null,
): GpsValidationResult {
  const requireGps = Boolean(meeting.require_gps ?? 1)
  const meetingLat = meeting.lat != null ? Number(meeting.lat) : null
  const meetingLng = meeting.lng != null ? Number(meeting.lng) : null
  const radius = meeting.radius_meters != null && Number(meeting.radius_meters) > 0 ? Number(meeting.radius_meters) : 200

  // If meeting does not enforce GPS or meeting coordinates are not set, pass
  if (!requireGps || meetingLat == null || meetingLng == null) {
    if (userLat != null && userLng != null && meetingLat != null && meetingLng != null) {
      const dist = calculateDistanceMeters(userLat, userLng, meetingLat, meetingLng)
      return { valid: true, distanceMeters: dist }
    }
    return { valid: true, distanceMeters: null }
  }

  // Meeting requires GPS: check if user provided valid coords
  if (userLat == null || userLng == null || !Number.isFinite(userLat) || !Number.isFinite(userLng)) {
    return {
      valid: false,
      distanceMeters: null,
      code: 'GPS_REQUIRED',
      error: 'Cuộc họp yêu cầu bật định vị GPS. Vui lòng cấp quyền định vị trên thiết bị để xác thực điểm danh.',
    }
  }

  const distance = calculateDistanceMeters(userLat, userLng, meetingLat, meetingLng)
  if (distance > radius) {
    return {
      valid: false,
      distanceMeters: distance,
      code: 'GPS_OUT_OF_RANGE',
      error: `Đồng chí đang ở cách địa điểm họp ${distance}m (vượt quá bán kính cho phép ${radius}m). Vui lòng đến đúng địa điểm họp để điểm danh.`,
    }
  }

  return { valid: true, distanceMeters: distance }
}
