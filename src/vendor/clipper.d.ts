/** Only the parts Kamer uses. */
interface P { X: number; Y: number }
declare const ClipperLib: {
  Clipper: { new (): { AddPath(p: P[], type: number, closed: boolean): boolean; Execute(op: number, out: P[][], subject: number, clip: number): boolean }; Orientation(p: P[]): boolean }
  ClipperOffset: new (miter?: number, arc?: number) => { AddPaths(p: P[][], join: number, end: number): void; Execute(out: P[][], by: number): void }
  PolyType: { ptSubject: number; ptClip: number }; ClipType: { ctUnion: number; ctDifference: number }; PolyFillType: { pftNonZero: number }; JoinType: { jtMiter: number }; EndType: { etClosedPolygon: number }
}
export default ClipperLib
