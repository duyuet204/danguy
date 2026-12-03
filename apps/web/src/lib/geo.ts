export interface GeoCoordinates {
  lat: number
  lng: number
  accuracy?: number
}

export interface GeoState {
  coords: GeoCoordinates | null
  loading: boolean
  error: string | null
}

/**
 * Get current browser GPS location.
 */
export function getCurrentPosition(options?: PositionOptions): Promise<GeoCoordinates> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Thiết bị hoặc trình duyệt không hỗ trợ định vị GPS.'))
      return
    }

    navigator.geolocation.getCurrentPosition(
      pos => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        })
      },
      err => {
        let message = 'Không thể xác định vị trí GPS.'
        switch (err.code) {
          case err.PERMISSION_DENIED:
            message = 'Quyền định vị GPS bị từ chối. Vui lòng bật định vị trên thiết bị và cấp quyền cho trình duyệt.'
            break
          case err.POSITION_UNAVAILABLE:
            message = 'Tín hiệu GPS không khả dụng. Vui lòng kiểm tra cài đặt vị trí của thiết bị.'
            break
          case err.TIMEOUT:
            message = 'Quá thời gian chờ lấy tín hiệu GPS. Vui lòng thử lại.'
            break
        }
        reject(new Error(message))
      },
      {
        enableHighAccuracy: true,
        timeout: options?.timeout ?? 10000,
        maximumAge: options?.maximumAge ?? 5000,
        ...options,
      },
    )
  })
}

/**
 * Calculates distance in meters between two GPS coordinates using Haversine formula.
 */
export function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3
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

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters}m`
  return `${(meters / 1000).toFixed(1)}km`
}
