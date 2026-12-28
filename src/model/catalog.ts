import type { Preset } from './types'
import { STAIRS } from './stairs'
/** Everyday sizes in cm (width, depth, height). Beds use South African mattress sizes, with a little for the frame. */
type Row = [name: string, kind: string, w: number, d: number, h: number, color: string, tags?: string, z?: number, opt?: Preset['opt']]
const OAK = '#b98d5f', WAL = '#7a5439', WHT = '#eceae6', GRY = '#8b939c', BLU = '#4f6f8f', GRN = '#6f8a72', RUST = '#b5654a', SAND = '#cdb99a', CHAR = '#4b5058', STL = '#b9bec3', PLUM = '#7d6480', MUS = '#cc9f45'

const groups: Record<string, Row[]> = {
  Seating: [
    ['Two-seater sofa', 'sofa', 160, 90, 85, GRN, 'couch loveseat'], ['Three-seater sofa', 'sofa', 215, 92, 85, BLU, 'couch'], ['Four-seater sofa', 'sofa', 265, 95, 85, GRY, 'couch'],
    ['Corner sofa', 'corner', 270, 210, 85, GRY, 'couch l-shape sectional'], ['Large corner sofa', 'corner', 320, 250, 85, SAND, 'couch l-shape sectional'], ['Sofa with chaise', 'corner', 250, 160, 85, RUST, 'couch lounger'],
    ['Sleeper couch', 'sofa', 200, 95, 88, PLUM, 'sofa bed'], ['Armchair', 'sofa', 85, 85, 85, RUST, 'chair'], ['Wingback chair', 'sofa', 78, 85, 108, MUS, 'armchair'], ['Recliner', 'sofa', 95, 98, 104, WAL, 'lazyboy armchair'],
    ['Accent chair', 'sofa', 70, 72, 78, GRN, 'occasional armchair'], ['Ottoman', 'pouf', 80, 60, 42, SAND, 'footstool'], ['Pouf', 'pouf', 50, 50, 38, MUS, 'footstool'], ['Bench', 'bench', 120, 38, 46, OAK, 'entrance'], ['Bean bag', 'pouf', 90, 90, 70, BLU],
  ],
  Tables: [
    ['Coffee table', 'table', 110, 60, 42, OAK, 'lounge'], ['Round coffee table', 'round', 80, 80, 42, WAL, 'lounge'], ['Glass coffee table', 'glass', 110, 60, 42, STL, 'lounge'], ['Side table', 'round', 45, 45, 52, OAK, 'end lamp'],
    ['Nesting table', 'table', 50, 40, 48, OAK, 'side'], ['Console table', 'table', 120, 35, 80, WAL, 'entrance hall server'], ['Dining table, 4 seats', 'table', 120, 80, 75, OAK], ['Dining table, 6 seats', 'table', 180, 90, 75, OAK], ['Dining table, 8 seats', 'table', 220, 100, 75, WAL], ['Dining table, 10 seats', 'table', 280, 110, 75, WAL],
    ['Round table, 4 seats', 'round', 110, 110, 75, OAK, 'dining'], ['Round table, 6 seats', 'round', 140, 140, 75, OAK, 'dining'], ['Oval dining table', 'round', 200, 110, 75, WAL, 'dining'], ['Bistro table', 'round', 65, 65, 75, WHT, 'cafe'],
    ['Dining chair', 'chair', 45, 52, 88, OAK], ['Upholstered chair', 'chair', 50, 58, 92, GRY, 'dining'], ['Bar stool', 'stool', 40, 40, 72, CHAR, 'kitchen counter'], ['Stool', 'stool', 36, 36, 45, OAK],
  ],
  Bedroom: [
    ['Single bed', 'bed', 95, 196, 100, BLU, '91 x 188'], ['Three-quarter bed', 'bed', 111, 196, 100, GRN, '107 x 188'], ['Double bed', 'bed', 141, 196, 105, GRY, '137 x 188'], ['Queen bed', 'bed', 156, 196, 110, BLU, '152 x 188'], ['King bed', 'bed', 187, 196, 115, SAND, '183 x 188'],
    ['Queen bed, extra length', 'bed', 156, 208, 110, GRN, '152 x 200 xl'], ['King bed, extra length', 'bed', 187, 208, 115, PLUM, '183 x 200 xl'], ['Bunk bed', 'bunk', 98, 200, 165, OAK, 'kids children double bunkbed'], ['Bunk bed, double below', 'bunkw', 146, 200, 170, WHT, 'kids children triple bunkbed'], ['Loft bed with desk', 'loft', 98, 200, 185, OAK, 'kids children bunkbed bunk high study'], ['Cot', 'cot', 70, 132, 95, WHT, 'crib baby nursery'], ['Feeding chair', 'highchair', 58, 78, 104, GRN, 'high chair highchair kids baby toddler dining'],
    ['Bedside table', 'drawers', 45, 40, 52, OAK, 'nightstand pedestal'], ['Chest of drawers', 'drawers', 90, 45, 95, OAK, 'dresser compactum'], ['Wide chest of drawers', 'drawers', 150, 48, 80, WAL, 'dresser'], ['Dressing table', 'desk', 110, 45, 76, WHT, 'vanity'],
    ['Wardrobe, 2 doors', 'cabinet', 100, 60, 210, WHT, 'cupboard closet'], ['Wardrobe, 3 doors', 'cabinet', 150, 60, 210, OAK, 'cupboard closet'], ['Wardrobe, 4 doors', 'cabinet', 200, 60, 220, WHT, 'cupboard closet'], ['Blanket box', 'pouf', 110, 45, 45, WAL, 'chest kist'], ['Changing table', 'drawers', 90, 55, 95, WHT, 'baby nursery'],
  ],
  Storage: [
    ['Bookshelf', 'shelf', 80, 30, 200, OAK, 'bookcase'], ['Wide bookshelf', 'shelf', 160, 35, 200, WAL, 'bookcase'], ['Low bookshelf', 'shelf', 120, 30, 80, WHT, 'bookcase'], ['Cube shelf, 2 × 4', 'shelf', 77, 39, 147, WHT, 'unit'], ['Cube shelf, 4 × 4', 'shelf', 147, 39, 147, WHT, 'unit'],
    ['Sideboard', 'cabinet', 160, 45, 80, WAL, 'server buffet'], ['Display cabinet', 'cabinet', 90, 40, 190, OAK, 'china'], ['TV unit', 'cabinet', 160, 42, 48, OAK, 'stand media plasma'], ['Large TV unit', 'cabinet', 220, 45, 50, WAL, 'stand media plasma'], ['Shoe cabinet', 'cabinet', 80, 25, 110, WHT, 'entrance'], ['Filing cabinet', 'drawers', 47, 62, 132, GRY, 'office'], ['Storage rack', 'shelf', 100, 45, 180, STL, 'garage shelving'], ['Safe', 'box', 45, 40, 60, CHAR],
  ],
  Kitchen: [
    ['Counter, 60 cm', 'counter', 60, 60, 90, WHT, 'cupboard base unit'], ['Counter, 90 cm', 'counter', 90, 60, 90, WHT, 'cupboard base unit'], ['Counter, 120 cm', 'counter', 120, 60, 90, WHT, 'cupboard base unit'], ['Kitchen island', 'counter', 180, 90, 90, GRN], ['Kitchen drawers', 'cdrawer', 60, 60, 90, WHT, 'unit base'], ['Kitchen sink', 'sink', 120, 60, 90, WHT, 'basin zinc drainer'], ['Single sink', 'sink1', 60, 60, 90, WHT, 'basin zinc prep'], ['Double sink', 'sink2', 90, 60, 90, WHT, 'basin zinc two bowls'], ['Dishwasher under counter', 'udish', 60, 60, 90, WHT, 'machine'], ['Washing machine under counter', 'uwash', 60, 60, 90, WHT, 'machine laundry'],
    ['Wall cupboard', 'wallcab', 80, 33, 70, WHT, 'unit', 145], ['Pantry cupboard', 'cabinet', 60, 60, 215, WHT, 'grocery tall'], ['Fridge freezer', 'fridge', 60, 66, 185, STL], ['Double-door fridge', 'fridge2', 91, 74, 179, STL, 'wide side by side american french'], ['Bar fridge', 'fridge', 48, 50, 85, WHT], ['Chest freezer', 'box', 95, 60, 86, WHT, 'deep'],
    ['Stove, 60 cm', 'stove', 60, 60, 90, STL, 'oven cooker hob'], ['Stove, 90 cm', 'stove', 90, 60, 90, STL, 'oven cooker hob gas'], ['Dishwasher', 'washer', 60, 60, 85, STL], ['Microwave', 'wallflat', 50, 38, 29, CHAR, 'oven', 90], ['Bin', 'cyl', 30, 30, 65, STL, 'dustbin trash'],
  ],
  Bathroom: [
    ['Toilet', 'toilet', 38, 68, 80, '#f4f5f5', 'loo wc'], ['Basin', 'basin', 55, 45, 85, '#f4f5f5', 'sink pedestal'], ['Vanity unit', 'sink', 90, 48, 85, OAK, 'basin'], ['Bath', 'bath', 170, 75, 56, '#f4f5f5', 'tub'], ['Small bath', 'bath', 150, 70, 56, '#f4f5f5', 'tub'], ['Freestanding bath', 'bath', 170, 80, 60, '#f4f5f5', 'tub'],
    ['Shower, 90 × 90', 'shower', 90, 90, 200, WHT], ['Shower, 120 × 90', 'shower', 120, 90, 200, WHT], ['Washing machine', 'washer', 60, 60, 85, WHT, 'laundry front loader'], ['Tumble dryer', 'washer', 60, 60, 85, WHT, 'laundry'], ['Top loader', 'box', 60, 62, 102, WHT, 'laundry washing machine'], ['Laundry basket', 'cyl', 42, 42, 60, SAND, 'hamper'], ['Bathroom cabinet', 'wallcab', 60, 16, 70, WHT, 'mirror medicine', 130],
  ],
  Office: [
    ['Desk', 'desk', 140, 70, 74, OAK, 'study'], ['Small desk', 'desk', 100, 55, 74, WHT, 'study'], ['Large desk', 'desk', 180, 80, 74, WAL, 'study'], ['Standing desk', 'desk', 140, 70, 110, OAK, 'sit stand'], ['Corner desk', 'ldesk', 160, 140, 74, OAK, 'l-shape study gaming'],
    ['Office chair', 'office', 65, 65, 110, CHAR, 'desk gaming'], ['Monitor', 'tv', 61, 20, 48, CHAR, 'screen computer', 74], ['Ultrawide monitor', 'tv', 82, 24, 48, CHAR, 'screen computer', 74], ['Printer', 'wallflat', 45, 38, 25, CHAR, '', 74], ['Sim racing rig', 'treadmill', 62, 140, 95, CHAR, 'gaming seat wheel pedals'],
  ],
  'Decor and TV': [
    ['TV, 43 inch', 'tv', 96, 24, 61, CHAR, 'television screen', 48], ['TV, 55 inch', 'tv', 123, 26, 77, CHAR, 'television screen', 48], ['TV, 65 inch', 'tv', 145, 30, 89, CHAR, 'television screen', 48], ['TV, 75 inch', 'tv', 167, 34, 102, CHAR, 'television screen', 48], ['TV, 85 inch', 'tv', 190, 36, 115, CHAR, 'television screen', 48],
    ['Rug, 160 × 230', 'rug', 230, 160, 1, RUST, 'carpet'], ['Rug, 200 × 300', 'rug', 300, 200, 1, SAND, 'carpet'], ['Runner', 'rug', 240, 70, 1, BLU, 'carpet passage'], ['Round rug', 'rrug', 200, 200, 1, GRN, 'carpet'],
    ['Large plant', 'plant', 80, 80, 170, RUST, 'tree pot'], ['Medium plant', 'plant', 50, 50, 95, WHT, 'pot'], ['Small plant', 'plant', 26, 26, 38, WHT, 'pot', 75],
    ['Curtain', 'curtain', 150, 14, 240, '#c9b8a8', 'drapes window fabric'], ['Shower curtain', 'curtain', 170, 12, 200, '#eceae6', 'bathroom bath'], ['Room divider curtain', 'curtain', 300, 14, 245, '#33475b', 'drapes partition'], ['Floor mirror', 'wallflat', 70, 5, 170, STL], ['Fireplace', 'fireplace', 130, 40, 115, '#d5cfc6'], ['Air conditioner', 'wallflat', 85, 22, 30, WHT, 'aircon split unit', 215], ['Heater', 'wallflat', 80, 14, 60, WHT, 'oil panel'],
  ],
  Lamps: [
    ['Floor lamp', 'lamp', 42, 42, 155, '#efe3c4', 'light standing'], ['Tripod lamp', 'tripod', 55, 55, 155, '#efe3c4', 'light standing floor'], ['Arc lamp', 'arc', 140, 36, 200, '#e9e2d4', 'light standing floor lounge reading'], ['Table lamp', 'tlamp', 28, 28, 48, '#efe3c4', 'light bedside', 52], ['Small table lamp', 'tlamp', 20, 20, 34, '#efe3c4', 'light bedside', 52], ['Desk lamp', 'dlamp', 18, 42, 45, MUS, 'light reading study', 75],
    ['Pendant light', 'pendant', 40, 40, 85, '#e9e2d4', 'hanging ceiling lamp', 175], ['Large pendant', 'pendant', 65, 65, 90, MUS, 'hanging ceiling lamp dining', 170], ['Row of pendants', 'pendants', 120, 24, 85, '#e9e2d4', 'hanging ceiling lamp kitchen island counter', 175], ['Chandelier', 'chandelier', 80, 80, 80, MUS, 'hanging ceiling lamp dining', 180], ['Ceiling light', 'dome', 40, 40, 11, '#f3ead6', 'lamp round flush', 249], ['Wall light', 'sconce', 16, 20, 28, '#efe3c4', 'lamp sconce bedside passage', 150],
  ],
  Pictures: [
    ['Portrait', 'art', 50, 4, 70, OAK, 'painting picture wall art woman frame', 115, { pic: 'woman' }], ['Portrait, man with a hat', 'art', 50, 4, 70, CHAR, 'painting picture wall art frame', 115, { pic: 'man' }], ['Dog portrait', 'art', 40, 4, 52, WAL, 'painting picture wall art pet frame', 124, { pic: 'dog' }], ['Mountain painting', 'art', 100, 4, 70, WAL, 'picture wall art landscape frame', 118, { pic: 'hills' }],
    ['Seascape', 'art', 120, 4, 82, WHT, 'painting picture wall art landscape boats frame', 112, { pic: 'sea' }], ['Karoo landscape', 'art', 100, 4, 70, OAK, 'painting picture wall art windmill frame', 118, { pic: 'windmill' }], ['Protea print', 'art', 50, 4, 70, OAK, 'painting picture wall art flower botanical frame', 115, { pic: 'protea' }], ['Leaf print', 'art', 40, 4, 60, CHAR, 'picture wall art plant botanical frame', 120, { pic: 'leaves' }],
    ['Abstract shapes', 'art', 70, 4, 100, CHAR, 'painting picture wall art modern frame', 100, { pic: 'shapes' }], ['Large abstract', 'art', 150, 4, 105, WHT, 'painting picture wall art modern canvas frame', 100, { pic: 'blocks' }], ['Brush strokes', 'art', 120, 4, 84, OAK, 'painting picture wall art modern abstract frame', 110, { pic: 'waves' }], ['City at night', 'art', 90, 4, 62, CHAR, 'painting picture wall art skyline frame', 119, { pic: 'city' }],
    ['Small photo frame', 'photo', 15, 9, 20, OAK, 'picture portrait standing counter desk shelf', undefined, { pic: 'dog' }], ['Standing portrait', 'photo', 21, 11, 29, CHAR, 'picture photo frame counter desk shelf', undefined, { pic: 'woman' }], ['Standing landscape', 'photo', 30, 11, 22, WHT, 'picture photo frame counter desk shelf', undefined, { pic: 'sea' }], ['Leaning print', 'photo', 40, 12, 56, OAK, 'picture painting frame counter kitchen sideboard shelf', undefined, { pic: 'protea' }],
  ],
  'Play and garage': [
    ['Upright piano', 'piano', 150, 62, 122, WAL, 'music'], ['Digital piano', 'piano', 138, 45, 80, CHAR, 'music keyboard'], ['Pool table', 'pool', 254, 142, 80, '#3f7d5b', 'billiards snooker'], ['Table tennis', 'pingpong', 274, 152, 76, '#2f6577', 'ping pong'], ['Treadmill', 'treadmill', 80, 180, 140, GRY, 'gym'], ['Weight bench', 'bench', 125, 45, 48, CHAR, 'gym'], ['Exercise bike', 'bike', 52, 110, 125, RUST, 'gym'],
    ['Bicycle', 'bike', 60, 178, 105, BLU], ['Hatchback', 'car', 175, 400, 148, RUST, 'car garage'], ['Bakkie', 'car', 187, 535, 181, STL, 'car pickup truck garage'], ['SUV', 'car', 188, 465, 170, CHAR, 'car garage'], ['Workbench', 'table', 160, 65, 90, OAK, 'garage tools'], ['Dog bed', 'pouf', 90, 65, 18, GRY, 'pet basket'],
  ],
  Outdoor: [
    ['Kettle braai', 'cyl', 60, 60, 100, CHAR, 'bbq grill weber'], ['Built-in braai', 'fireplace', 120, 65, 200, RUST, 'bbq grill'], ['Gas braai', 'braai', 135, 60, 115, CHAR, 'bbq grill'], ['Patio table', 'table', 180, 90, 74, WAL, 'garden'], ['Patio chair', 'chair', 58, 60, 88, CHAR, 'garden'], ['Sun lounger', 'bench', 65, 195, 35, SAND, 'pool'], ['Patio umbrella', 'umbrella', 270, 270, 250, SAND, 'shade'], ['Hot tub', 'hottub', 200, 200, 90, WAL, 'jacuzzi spa'], ['Garden bench', 'bench', 150, 60, 45, OAK],
    ['Tree', 'tree', 400, 400, 500, '#6f9a5f', 'garden shade'], ['Small tree', 'tree', 220, 220, 300, '#83a86b', 'garden'], ['Shrub', 'shrub', 90, 90, 80, '#6d8c57', 'bush garden plant'], ['Hedge', 'hedge', 200, 50, 120, '#5f8450', 'garden screen'], ['Wooden fence', 'fence', 360, 8, 180, WAL, 'garden boundary'], ['Picket fence', 'fence', 240, 6, 95, WHT, 'garden boundary'],
    ['Driveway gate', 'gate', 400, 10, 180, CHAR, 'boundary'], ['Garden gate', 'gate', 100, 10, 150, CHAR, 'boundary'], ['Garden shed', 'shed', 240, 180, 230, OAK, 'wendy house hut storage'], ['Water tank, 2 500 l', 'cyl', 142, 142, 196, '#5c7a6a', 'jojo rain'], ['Water tank, 5 000 l', 'cyl', 182, 182, 226, '#5c7a6a', 'jojo rain'], ['Drum braai', 'drum', 95, 55, 90, CHAR, 'bbq barbecue grill'], ['Braai with side shelves', 'braai', 165, 65, 118, STL, 'bbq barbecue grill gas'], ['Pizza oven', 'pizza', 110, 100, 190, RUST, 'wood fired'], ['Outdoor kitchen', 'counter', 240, 65, 90, GRY, 'bbq barbecue counter bar'],
    ['Outdoor sofa', 'sofa', 190, 82, 72, SAND, 'patio lounge'], ['Outdoor corner sofa', 'corner', 240, 200, 72, GRY, 'patio lounge'], ['Outdoor armchair', 'sofa', 82, 80, 72, SAND, 'patio lounge'], ['Hanging egg chair', 'egg', 105, 105, 195, CHAR, 'patio swing'], ['Low patio table', 'table', 110, 60, 38, WAL, 'coffee outdoor'], ['Round patio table', 'round', 120, 120, 74, CHAR, 'outdoor'], ['Picnic table', 'picnic', 180, 150, 75, WAL, 'bench outdoor'], ['Hammock', 'hammock', 300, 105, 110, BLU, 'outdoor'], ['Bar table', 'round', 70, 70, 105, WAL, 'outdoor'],
    ['Pergola', 'pergola', 360, 300, 250, WAL, 'shade gazebo lapa'], ['Swing set', 'swing', 250, 160, 210, WAL, 'kids play'], ['Planter box', 'planter', 120, 40, 70, WAL, 'flowers herbs vegetables'], ['Fountain', 'fountain', 140, 140, 120, GRY, 'water feature'], ['Garden light', 'post', 14, 14, 70, CHAR, 'lamp bollard'], ['Wheelie bin', 'bin', 58, 74, 107, GRN, 'rubbish dustbin'],
    ['Fire pit', 'firepit', 100, 100, 40, GRY, 'boma'], ['Trampoline', 'tramp', 305, 305, 90, BLU, 'kids'], ['Washing line', 'washline', 300, 300, 185, GRY, 'laundry clothes rotary'],
  ],
  Stairs: [
    ...STAIRS.map((s): Row => [s.name, s.kind, s.w, s.d, 280, s.kind === 'stairs-spiral' ? CHAR : OAK, 'staircase steps', 0, s.kind === 'stairs-spiral' ? { open: true, rail: 'left' } : { rail: 'left' }]),
    ['Floating stairs', 'stairs', 90, 400, 280, WAL, 'staircase steps open modern', 0, { open: true, rail: 'right' }], ['Wide stairs', 'stairs', 160, 420, 280, WHT, 'staircase steps grand', 0, { rail: 'both' }],
  ],
  'Building parts': [
['Square pillar', 'pillar', 30, 30, 240, WHT, 'column'], ['Round pillar', 'column', 30, 30, 240, WHT, 'column'], ['Built-in cupboard', 'cabinet', 240, 60, 240, WHT, 'bic wardrobe'], ['Geyser', 'cyl', 50, 50, 140, WHT, 'boiler water heater'], ['Person, for scale', 'person', 50, 30, 172, BLU, 'human'],
  ],
}
export const CATALOG: Preset[] = Object.entries(groups).flatMap(([cat, rows]) => rows.map(([name, kind, w, d, h, color, tags, z, opt]) => ({ id: `${cat}:${name}`, cat, name, kind, w, d, h, color, tags, z, opt })))
/** Things that are the same but for their size or type, so one can be swapped for another where it stands. */
const SAME: string[][] = [
  ['Two-seater sofa', 'Three-seater sofa', 'Four-seater sofa', 'Corner sofa', 'Large corner sofa', 'Sofa with chaise', 'Sleeper couch'], ['Armchair', 'Wingback chair', 'Recliner', 'Accent chair'], ['Ottoman', 'Pouf', 'Bean bag'],
  ['Coffee table', 'Round coffee table', 'Glass coffee table', 'Side table', 'Nesting table'], ['Dining table, 4 seats', 'Dining table, 6 seats', 'Dining table, 8 seats', 'Dining table, 10 seats', 'Round table, 4 seats', 'Round table, 6 seats', 'Oval dining table', 'Bistro table'], ['Dining chair', 'Upholstered chair'], ['Bar stool', 'Stool'],
  ['Single bed', 'Three-quarter bed', 'Double bed', 'Queen bed', 'King bed', 'Queen bed, extra length', 'King bed, extra length', 'Bunk bed', 'Bunk bed, double below', 'Loft bed with desk'], ['Bedside table', 'Chest of drawers', 'Wide chest of drawers'], ['Wardrobe, 2 doors', 'Wardrobe, 3 doors', 'Wardrobe, 4 doors', 'Built-in cupboard'],
  ['Bookshelf', 'Wide bookshelf', 'Low bookshelf', 'Cube shelf, 2 × 4', 'Cube shelf, 4 × 4'], ['TV unit', 'Large TV unit'], ['Kitchen sink', 'Single sink', 'Double sink'], ['Counter, 60 cm', 'Counter, 90 cm', 'Counter, 120 cm', 'Kitchen drawers'], ['Fridge freezer', 'Double-door fridge', 'Bar fridge'], ['Stove, 60 cm', 'Stove, 90 cm'],
  ['Basin', 'Vanity unit'], ['Bath', 'Small bath', 'Freestanding bath'], ['Shower, 90 × 90', 'Shower, 120 × 90'], ['Washing machine', 'Tumble dryer', 'Top loader'], ['Desk', 'Small desk', 'Large desk', 'Standing desk', 'Corner desk'], ['Monitor', 'Ultrawide monitor'],
  ['TV, 43 inch', 'TV, 55 inch', 'TV, 65 inch', 'TV, 75 inch', 'TV, 85 inch'], ['Rug, 160 × 230', 'Rug, 200 × 300', 'Runner', 'Round rug'], ['Floor lamp', 'Tripod lamp', 'Arc lamp'], ['Table lamp', 'Small table lamp', 'Desk lamp'], ['Pendant light', 'Large pendant', 'Row of pendants', 'Chandelier', 'Ceiling light'], ['Large plant', 'Medium plant', 'Small plant'], ['Upright piano', 'Digital piano'], ['Hatchback', 'Bakkie', 'SUV'],
  ['Kettle braai', 'Gas braai', 'Drum braai', 'Braai with side shelves', 'Built-in braai', 'Pizza oven'], ['Patio table', 'Round patio table', 'Low patio table', 'Picnic table', 'Bar table'], ['Outdoor sofa', 'Outdoor corner sofa', 'Outdoor armchair', 'Hanging egg chair'], ['Tree', 'Small tree', 'Shrub', 'Hedge'], ['Wooden fence', 'Picket fence'], ['Driveway gate', 'Garden gate'], ['Water tank, 2 500 l', 'Water tank, 5 000 l'], ['Square pillar', 'Round pillar'],
]
/** The others like this one, itself among them. By its name; or when it was renamed, by what it is and how big. */
export function others(i: { name: string; kind: string; w: number; d: number }): { list: Preset[]; now?: Preset } {
  const now = CATALOG.find((p) => p.name === i.name && p.kind === i.kind) ?? CATALOG.filter((p) => p.kind === i.kind).sort((a, b) => Math.abs(a.w - i.w) + Math.abs(a.d - i.d) - Math.abs(b.w - i.w) - Math.abs(b.d - i.d))[0]
  const set = now && SAME.find((l) => l.includes(now.name)); return { list: set ? set.map((n) => CATALOG.find((p) => p.name === n)!) : [], now }
}
export const CATEGORIES = Object.keys(groups)
export const SWATCHES = [WHT, SAND, OAK, WAL, MUS, RUST, PLUM, BLU, GRN, GRY, STL, CHAR]
/** What something of your own can look like. */
export const LOOKS: [kind: string, name: string][] = [
  ['box', 'Plain box'], ['cyl', 'Plain, round'], ['lbox', 'Plain, L-shaped'], ['sofa', 'Sofa or armchair'], ['corner', 'Corner sofa'], ['chair', 'Chair'], ['stool', 'Stool'], ['highchair', 'Feeding chair'], ['bench', 'Bench'], ['pouf', 'Ottoman'], ['bed', 'Bed'], ['bunk', 'Bunk bed'], ['table', 'Table'], ['round', 'Round or oval table'], ['desk', 'Desk'], ['ldesk', 'Corner desk'],
  ['cabinet', 'Cupboard with doors'], ['drawers', 'Drawers'], ['shelf', 'Open shelves'], ['wallcab', 'Wall cupboard'], ['counter', 'Kitchen counter'], ['fridge', 'Fridge'], ['tv', 'TV or screen'], ['rug', 'Rug'], ['rrug', 'Round rug'], ['plant', 'Plant'], ['lamp', 'Lamp'], ['pendant', 'Hanging lamp'], ['curtain', 'Curtain'], ['art', 'Picture on the wall'], ['photo', 'Standing picture'],
]
