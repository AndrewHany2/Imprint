export interface ImageRecord {
  id: number
  session_id: number
  file_path: string
  filename: string
  file_type: string
  orientation: string | null
  width: number | null
  height: number | null
  captured_at: string | null
  thumbnail_path: string | null
  culled: number
  star_rating: number
}
