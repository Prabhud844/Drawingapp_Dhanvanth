/* DoodleCoach built-in lesson library.
 * Every lesson is data: [sentence, [shape codes]] per step, on a 200 x 200 canvas.
 * Shape codes (see shapes.js):
 *   C cx cy r            circle            E cx cy rx ry [rot]   oval (rot in degrees)
 *   L x1 y1 x2 y2        line              P x1 y1 x2 y2 ...     open line through points
 *   G x1 y1 x2 y2 ...    closed shape      R x y w h [radius]    box
 *   Q x1 y1 cx cy x2 y2  curve             B x1 y1 c1x c1y c2x c2y x2 y2   cubic curve
 *   A cx cy r a0 a1      arc (degrees, 0 = right, 90 = down)
 *   S cx cy ro ri n      star              K cx cy rx ry n       fluffy cloud with n bumps
 *   D <svg path>         raw path          add * after the letter to fill it (C* = dot)
 * q: [question, stepIndex] - the photo-check questions. "Almost" jumps to that step.
 * Sentence rules (checked by the audit): max 9 words per sentence, no and/then/also.
 */
var LESSONS = [];
function L(id, n, c, l, em, s, q, cheer) { LESSONS.push({ id: id, n: n, c: c, l: l, em: em, s: s, q: q, cheer: cheer }); }

/* ---------------- Animals ---------------- */
L("cat", "Happy Cat", "Animals", 1, "🐱", [
  ["Draw ONE big circle. This is the head!", ["C 100 104 46"]],
  ["Add two pointy ears on TOP.", ["P 66 72 70 34 94 60", "P 106 60 130 34 134 72"]],
  ["Two round eyes. Like little balls!", ["C* 84 98 6", "C* 116 98 6"]],
  ["A tiny nose. A small triangle!", ["G* 94 112 106 112 100 120"]],
  ["A happy smile under the nose.", ["A 92 120 8 0 160", "A 108 120 8 20 180"]],
  ["Whiskers! Three lines on each side.", ["L 70 112 40 106", "L 70 118 38 118", "L 70 124 40 130", "L 130 112 160 106", "L 130 118 162 118", "L 130 124 160 130"]]
], [["Is the head a BIG circle?", 0], ["Are the ears on TOP?", 1], ["Do you see whiskers on BOTH sides?", 5]],
  "Meow! What a happy cat. You did it!");

L("fish", "Swimmy Fish", "Animals", 1, "🐟", [
  ["Draw a big oval. An egg on its side!", ["E 90 100 52 34"]],
  ["Add a tail. A triangle at the back!", ["G 140 100 176 74 176 126"]],
  ["One round eye at the front.", ["C 64 92 8", "C* 64 92 3"]],
  ["Draw a small smile.", ["A 58 104 10 30 120"]],
  ["Add a fin on top. Like a hill!", ["Q 76 68 96 40 116 68"]],
  ["Three bubbles go UP!", ["C 34 70 6", "C 26 50 8", "C 36 26 10"]]
], [["Is the body a big oval?", 0], ["Is the tail at the back?", 1], ["Do the bubbles go UP?", 5]],
  "Blub blub! Your fish can swim!");

L("bird", "Little Bird", "Animals", 1, "🐦", [
  ["Draw a big circle. This is the body!", ["C 96 112 42"]],
  ["Add a small head on top.", ["C 130 70 22"]],
  ["A pointy beak! A little triangle.", ["G 150 64 174 72 150 80"]],
  ["One eye on the head.", ["C* 134 66 4"]],
  ["Draw a wing. Like a leaf!", ["Q 70 112 92 84 116 112", "Q 70 112 92 136 116 112"]],
  ["Two thin legs go down.", ["P 86 153 82 174 74 180", "L 82 174 90 180", "P 106 153 108 174 100 180", "L 108 174 116 180"]]
], [["Is the head smaller than the body?", 1], ["Is the beak pointy?", 2], ["Do the legs go down?", 5]],
  "Tweet tweet! Your bird is ready to fly!");

L("frog", "Green Frog", "Animals", 1, "🐸", [
  ["Draw a wide oval. This is the face!", ["E 100 120 60 40"]],
  ["Two eyes on TOP. Like balloons!", ["C 72 82 18", "C 128 82 18"]],
  ["Put dots inside the eyes.", ["C* 72 82 7", "C* 128 82 7"]],
  ["A BIG smile! Wide like a banana.", ["A 100 104 36 30 150"]],
  ["Two little dots for the nose.", ["C* 94 112 2", "C* 106 112 2"]],
  ["Add two feet at the bottom.", ["E 66 162 18 8", "E 134 162 18 8"]]
], [["Are the eyes on top?", 1], ["Is the smile wide?", 3], ["Can you see two feet?", 5]],
  "Ribbit! Your frog wants to jump!");

L("bunny", "Soft Bunny", "Animals", 2, "🐰", [
  ["Draw a round head.", ["C 100 122 40"]],
  ["Two LONG ears go up!", ["E 82 56 12 32", "E 118 56 12 32"]],
  ["Little lines inside the ears.", ["E 82 58 5 20", "E 118 58 5 20"]],
  ["Two eyes. A tiny nose!", ["C* 86 114 5", "C* 114 114 5", "G* 95 126 105 126 100 132"]],
  ["Two big teeth. Like little doors!", ["R 94 136 6 9 1", "R 100 136 6 9 1"]],
  ["Whiskers on each side!", ["L 80 130 50 124", "L 80 136 50 140", "L 120 130 150 124", "L 120 136 150 140"]]
], [["Are the ears LONGER than the head?", 1], ["Is the nose tiny?", 3], ["Do you see whiskers?", 5]],
  "Hop hop! What a fluffy bunny!");

L("dog", "Good Dog", "Animals", 2, "🐶", [
  ["Draw a big circle. The head!", ["C 100 100 44"]],
  ["Two floppy ears hang DOWN.", ["E 56 104 14 30 15", "E 144 104 14 30 -15"]],
  ["Two eyes. Like little dots!", ["C* 84 92 6", "C* 116 92 6"]],
  ["A big nose. A fat oval!", ["E* 100 112 12 8"]],
  ["A happy mouth under the nose.", ["A 90 122 10 0 160", "A 110 122 10 20 180"]],
  ["Add a little tongue!", ["Q 94 130 100 146 106 130"]]
], [["Do the ears hang down?", 1], ["Is the nose bigger than the eyes?", 3], ["Can you see the tongue?", 5]],
  "Woof woof! Such a good dog!");

L("bee", "Busy Bee", "Animals", 1, "🐝", [
  ["Draw a fat oval. The body!", ["E 100 110 44 32"]],
  ["Three stripes on the body.", ["Q 84 80 78 110 84 140", "Q 100 78 94 110 100 142", "Q 116 80 110 110 116 140"]],
  ["Two wings on top!", ["E 84 68 18 13 -25", "E 116 68 18 13 25"]],
  ["A round head at the front.", ["C 50 104 16"]],
  ["One eye. A happy smile!", ["C* 46 100 3", "A 50 106 6 20 160"]],
  ["Two feelers on the head.", ["Q 46 89 40 76 32 72", "Q 54 89 58 76 64 70"]],
  ["A tiny sting at the back.", ["G* 143 106 158 110 143 114"]]
], [["Are the stripes on the body?", 1], ["Are the wings on top?", 2], ["Is the sting at the back?", 6]],
  "Bzzz! A busy little bee!");

L("turtle", "Slow Turtle", "Animals", 2, "🐢", [
  ["Draw a big dome. The shell!", ["A 100 128 56 180 360"]],
  ["A flat line under the shell.", ["L 44 128 156 128"]],
  ["Shapes on the shell. Like tiles!", ["G 86 92 100 84 114 92 114 108 100 116 86 108", "L 86 92 66 84", "L 114 92 134 84", "L 86 108 70 128", "L 114 108 130 128"]],
  ["A round head pokes out.", ["C 170 116 14", "C* 174 112 3"]],
  ["Four short legs.", ["R 54 128 16 14 5", "R 80 128 16 14 5", "R 104 128 16 14 5", "R 130 128 16 14 5"]],
  ["A little tail at the back.", ["G 44 122 30 130 44 128"]]
], [["Is the shell round on top?", 0], ["Can you see the head?", 3], ["Does it have four legs?", 4]],
  "Slow and steady! Your turtle is great!");

L("butterfly", "Butterfly", "Animals", 2, "🦋", [
  ["A long thin body. An oval!", ["E 100 104 7 40"]],
  ["Two BIG wings on top.", ["E 68 80 30 24 -20", "E 132 80 30 24 20"]],
  ["Two smaller wings below.", ["E 74 128 20 16 20", "E 126 128 20 16 -20"]],
  ["Spots on the wings!", ["C 64 78 7", "C 136 78 7", "C* 74 128 4", "C* 126 128 4"]],
  ["Two feelers on the head.", ["Q 97 66 90 48 80 40", "Q 103 66 110 48 120 40", "C* 80 40 3", "C* 120 40 3"]]
], [["Are the wings the same on both sides?", 1], ["Are the small wings at the bottom?", 2], ["Can you see the feelers?", 4]],
  "Flutter flutter! A beautiful butterfly!");

/* ---------------- Nature ---------------- */
L("tree", "Big Tree", "Nature", 1, "🌳", [
  ["Two lines go up. The trunk!", ["L 88 176 92 112", "L 112 176 108 112"]],
  ["A BIG cloud on top. The leaves!", ["K 100 74 52 40 9"]],
  ["Two little branches. Like a Y!", ["L 92 144 76 130", "L 108 150 124 136"]],
  ["Some apples in the tree!", ["C 80 66 6", "C 116 56 6", "C 126 88 6", "C 88 94 6"]],
  ["Grass at the bottom.", ["P 50 176 56 166 62 176 68 166 74 176", "P 126 176 132 166 138 176 144 166 150 176"]]
], [["Is the top bigger than the trunk?", 1], ["Does the trunk go up?", 0], ["Can you see apples?", 3]],
  "What a tall, strong tree!");

L("flower", "Happy Flower", "Nature", 1, "🌸", [
  ["Draw a small circle. The middle!", ["C 100 80 16"]],
  ["Five petals around it. Like eggs!", ["E 100 50 18 13 -90", "E 128.5 70.7 18 13 -18", "E 117.6 104.3 18 13 54", "E 82.4 104.3 18 13 126", "E 71.5 70.7 18 13 198"]],
  ["A long stem goes down.", ["L 100 120 100 182"]],
  ["Two leaves on the stem.", ["E 84 152 17 7 30", "E 116 152 17 7 -30"]],
  ["A happy face in the middle!", ["C* 95 77 2", "C* 105 77 2", "A 100 82 6 20 160"]]
], [["Is the middle a circle?", 0], ["Are the petals all around?", 1], ["Can you see two leaves?", 3]],
  "Beautiful! Your flower is smiling!");

L("sun", "Sunny Sun", "Nature", 1, "☀️", [
  ["Draw a round circle.", ["C 100 100 36"]],
  ["Eight rays! Like little sticks.", ["L 144 100 166 100", "L 131 131 147 147", "L 100 144 100 166", "L 69 131 53 147", "L 56 100 34 100", "L 69 69 53 53", "L 100 56 100 34", "L 131 69 147 53"]],
  ["Two happy eyes.", ["A 88 96 6 200 340", "A 112 96 6 200 340"]],
  ["A big smile!", ["A 100 104 16 20 160"]],
  ["Two round cheeks.", ["C 78 112 6", "C 122 112 6"]]
], [["Is the sun round?", 0], ["Are there rays all around?", 1], ["Is the sun smiling?", 3]],
  "So bright! Your sun is shining!");

L("cloud", "Rain Cloud", "Nature", 1, "🌧️", [
  ["Draw a fluffy cloud. Bumpy edges!", ["K 100 78 62 30 10"]],
  ["Two sleepy eyes.", ["A 84 78 6 20 160", "A 116 78 6 20 160"]],
  ["A little smile.", ["A 100 86 8 20 160"]],
  ["Rain drops fall down!", ["L 70 124 66 138", "L 92 128 88 142", "L 114 124 110 138", "L 136 128 132 142", "L 80 150 76 164", "L 124 150 120 164"]]
], [["Is the cloud bumpy?", 0], ["Is the cloud smiling?", 2], ["Do the drops fall down?", 3]],
  "Pitter patter! It is raining!");

L("mushroom", "Little Mushroom", "Nature", 2, "🍄", [
  ["Draw a big dome. Like a hat!", ["A 100 104 56 180 360"]],
  ["Close it with a flat line.", ["L 44 104 156 104"]],
  ["A fat stem below.", ["Q 80 104 72 132 78 160", "L 78 160 122 160", "Q 122 160 128 132 120 104"]],
  ["Big spots on the cap!", ["C 72 86 9", "C 100 64 11", "C 128 86 9"]],
  ["A little door in the stem.", ["L 92 160 92 140", "A 100 140 8 180 360", "L 108 140 108 160"]],
  ["Grass at the bottom.", ["P 50 162 56 152 62 162 68 152 74 162", "P 126 162 132 152 138 162 144 152 150 162"]]
], [["Is the cap wider than the stem?", 2], ["Are the spots on the cap?", 3], ["Can you see the door?", 4]],
  "A cute mushroom house!");

L("mountain", "Tall Mountain", "Nature", 2, "⛰️", [
  ["Draw a BIG triangle. A mountain!", ["P 30 164 92 56 154 164"]],
  ["A smaller mountain next to it.", ["P 123 110 148 80 182 164"]],
  ["Snow on the top. A zigzag!", ["P 77 82 84 90 92 82 100 90 107 82"]],
  ["A round sun in the sky.", ["C 40 50 14"]],
  ["Water at the bottom. Wavy lines!", ["P 30 176 45 171 60 176 75 171 90 176 105 171 120 176 135 171 150 176 165 171 180 176"]]
], [["Is the first mountain the tallest?", 0], ["Is the snow on the top?", 2], ["Is the sun in the sky?", 3]],
  "Wow! A whole mountain land!");

/* ---------------- Space ---------------- */
L("rocket", "Zoom Rocket", "Space", 1, "🚀", [
  ["Draw a tall box. The body!", ["R 76 64 48 84 8"]],
  ["A pointy top! A triangle.", ["P 78 66 100 26 122 66"]],
  ["A round window.", ["C 100 96 13", "C 100 96 7"]],
  ["Two fins at the bottom.", ["P 76 116 54 150 76 146", "P 124 116 146 150 124 146"]],
  ["Fire comes out! Wiggly flames!", ["P 84 148 88 166 94 158 100 180 106 158 112 166 116 148"]],
  ["Stars in the sky!", ["S 40 50 10 4 5", "S 160 70 8 3.5 5", "S 44 140 7 3 5"]]
], [["Is the rocket tall?", 0], ["Are the fins at the bottom?", 3], ["Is the fire under the rocket?", 4]],
  "Three, two, one... BLAST OFF!");

L("planet", "Ring Planet", "Space", 2, "🪐", [
  ["Draw a big circle. The planet!", ["C 100 100 40"]],
  ["A wide ring. Like a flat oval!", ["E 100 104 76 18 -12"]],
  ["Three round spots.", ["C 86 84 7", "C 118 82 5", "C 112 124 5"]],
  ["Two little stars.", ["S 36 40 9 4 5", "S 166 160 8 3.5 5"]]
], [["Is the ring wider than the planet?", 1], ["Can you see the spots?", 2], ["Are the stars in the sky?", 3]],
  "Your planet is spinning in space!");

L("moon", "Sleepy Moon", "Space", 1, "🌙", [
  ["Draw a big C shape. The moon!", ["D M 120 34 A 66 66 0 1 0 120 166 A 80 80 0 0 1 120 34 Z"]],
  ["A sleepy eye. A little curve!", ["A 74 92 7 20 160"]],
  ["A small smile.", ["A 78 118 7 20 140"]],
  ["Stars all around!", ["S 150 50 10 4 5", "S 160 130 8 3.5 5", "S 130 90 6 2.5 5"]],
  ["A Z for sleepy time!", ["P 150 72 164 72 150 86 164 86"]]
], [["Is the moon a C shape?", 0], ["Is the eye a curve?", 1], ["Can you see the stars?", 3]],
  "Shhh... your moon is sleeping.");

L("robot", "Beep Robot", "Space", 2, "🤖", [
  ["Draw a square. The head!", ["R 70 40 60 50 8"]],
  ["Two round eyes.", ["C 87 60 8", "C 113 60 8"]],
  ["A straight mouth.", ["L 86 78 114 78"]],
  ["A stick on top. A ball on it!", ["L 100 40 100 24", "C* 100 19 5"]],
  ["A big box. The body!", ["L 92 90 92 98", "L 108 90 108 98", "R 66 98 68 58 8"]],
  ["Two arms. Two legs!", ["L 66 112 42 132", "L 134 112 158 132", "L 84 156 84 180", "L 116 156 116 180"]],
  ["Buttons on the body.", ["C* 88 116 4", "C* 100 116 4", "C* 112 116 4"]]
], [["Is the head a square?", 0], ["Is there a stick on top?", 3], ["Are there arms on both sides?", 5]],
  "Beep boop! Your robot can dance!");

/* ---------------- Food ---------------- */
L("icecream", "Ice Cream", "Food", 1, "🍦", [
  ["Draw a triangle. Point DOWN!", ["P 70 100 100 178 130 100"]],
  ["Lines on the cone. Like a net!", ["L 76 114 113 144", "L 124 114 87 144", "L 82 132 118 132"]],
  ["A round scoop on top!", ["K 100 82 34 22 7"]],
  ["A cherry on top!", ["C 100 50 8", "Q 100 42 104 32 112 28"]]
], [["Does the cone point down?", 0], ["Is the scoop on the cone?", 2], ["Is the cherry on top?", 3]],
  "Yum! That ice cream looks tasty!");

L("apple", "Red Apple", "Food", 1, "🍎", [
  ["Draw a big round apple.", ["D M 100 64 C 70 46 34 66 40 108 C 46 150 76 168 100 158 C 124 168 154 150 160 108 C 166 66 130 46 100 64 Z"]],
  ["A short stem goes up.", ["L 100 64 104 42"]],
  ["One leaf. Like a little boat!", ["Q 104 50 122 32 140 42", "Q 140 42 124 58 104 50"]],
  ["A shiny spot.", ["Q 60 102 62 82 76 72"]]
], [["Is the apple round?", 0], ["Is the stem on top?", 1], ["Can you see the leaf?", 2]],
  "Crunch! The best apple ever!");

L("cupcake", "Yum Cupcake", "Food", 2, "🧁", [
  ["Draw the cup. Wide on top!", ["G 62 112 138 112 126 170 74 170"]],
  ["Three lines on the cup.", ["L 82 114 86 168", "L 100 114 100 168", "L 118 114 114 168"]],
  ["Fluffy cream on top!", ["K 100 94 44 20 8"]],
  ["A cherry on top!", ["C 100 60 8"]],
  ["Little sprinkles on the cream.", ["L 76 92 82 88", "L 96 84 102 86", "L 118 90 124 86", "L 108 100 112 104", "L 86 102 90 98"]]
], [["Is the cup wide on top?", 0], ["Is the cream on the cup?", 2], ["Is the cherry on top?", 3]],
  "Sweet! What a yummy cupcake!");

L("pizza", "Pizza Slice", "Food", 1, "🍕", [
  ["Draw a big triangle. Point DOWN!", ["G 44 56 156 56 100 172"]],
  ["A fat crust on top.", ["R 40 40 120 16 8"]],
  ["Three round pepperonis!", ["C 82 76 9", "C 118 78 9", "C 100 112 9"]],
  ["Little cheese spots.", ["C* 68 64 2", "C* 132 94 2", "C* 98 140 2", "C* 106 90 2"]]
], [["Does the slice point down?", 0], ["Is the crust on top?", 1], ["Are there three pepperonis?", 2]],
  "Cheesy! A yummy pizza slice!");

L("banana", "Banana Fun", "Food", 2, "🍌", [
  ["Draw a long curve. Like a smile!", ["D M 40 70 C 50 150 140 162 172 112 C 130 130 74 118 58 62 Z"]],
  ["A little stem on top.", ["P 40 70 34 56 46 50 58 62"]],
  ["A dark tip at the end.", ["C* 169 113 4"]],
  ["Two eyes. A happy smile!", ["C* 88 122 3", "C* 106 128 3", "A 96 130 6 30 150"]]
], [["Is the banana curved?", 0], ["Is the stem on top?", 1], ["Is the banana smiling?", 3]],
  "Ha ha! A very funny banana!");

/* ---------------- Vehicles ---------------- */
L("car", "Fast Car", "Vehicles", 1, "🚗", [
  ["Draw a long box. The car body!", ["R 30 100 140 40 10"]],
  ["A roof on top. Like a hill!", ["P 58 100 74 70 126 70 144 100"]],
  ["Two windows inside the roof.", ["G 78 76 98 76 98 98 66 98", "G 104 76 122 76 136 98 104 98"]],
  ["Two round wheels!", ["C 66 140 16", "C 134 140 16"]],
  ["Dots in the wheels. A light!", ["C* 66 140 5", "C* 134 140 5", "C 160 112 5"]]
], [["Is the car long?", 0], ["Are the wheels at the bottom?", 3], ["Do the wheels have dots?", 4]],
  "Vroom vroom! A super fast car!");

L("boat", "Sail Boat", "Vehicles", 2, "⛵", [
  ["Draw the boat. A bowl shape!", ["G 40 130 160 130 140 160 60 160"]],
  ["A tall stick goes UP.", ["L 100 130 100 36"]],
  ["One BIG sail. A triangle!", ["G 104 42 104 124 154 124"]],
  ["A small flag on top!", ["G 100 36 120 42 100 48"]],
  ["Wavy water below.", ["P 20 172 35 166 50 172 65 166 80 172 95 166 110 172 125 166 140 172 155 166 170 172 185 166"]]
], [["Does the stick go straight up?", 1], ["Is the sail a triangle?", 2], ["Is the boat on water?", 4]],
  "Sail away! What a great boat!");

L("bus", "Big Bus", "Vehicles", 1, "🚌", [
  ["Draw a BIG long box.", ["R 20 70 160 80 12"]],
  ["Four square windows in a row.", ["R 32 82 26 24 4", "R 66 82 26 24 4", "R 100 82 26 24 4", "R 134 82 26 24 4"]],
  ["A door at the front.", ["R 150 112 20 34 3"]],
  ["Two round wheels!", ["C 56 150 15", "C 128 150 15"]],
  ["A line across the middle.", ["L 20 116 146 116"]]
], [["Is the bus long?", 0], ["Are the windows in a row?", 1], ["Does it have two wheels?", 3]],
  "Beep beep! All aboard your bus!");

L("train", "Choo Train", "Vehicles", 2, "🚂", [
  ["Draw a long box. The engine!", ["R 30 96 90 50 6"]],
  ["A small box on top. The cabin!", ["R 76 60 44 36 4"]],
  ["A chimney at the front.", ["R 40 70 16 26 2"]],
  ["Puffs of smoke go UP!", ["C 50 56 8", "C 62 40 10", "C 80 24 12"]],
  ["Three round wheels.", ["C 50 150 12", "C 80 150 12", "C 110 150 12"]],
  ["A window. A wagon behind!", ["R 86 68 24 20 3", "L 120 126 128 126", "R 128 106 46 40 6", "C 151 150 10"]]
], [["Is the engine longer than the cabin?", 1], ["Does the chimney go up?", 2], ["Can you see smoke?", 3]],
  "Choo choo! Your train is going places!");

L("bike", "My Bicycle", "Vehicles", 3, "🚲", [
  ["Two big wheels. Same size!", ["C 56 132 30", "C 144 132 30"]],
  ["Small dots in the middle.", ["C* 56 132 4", "C* 144 132 4"]],
  ["The frame. Lines like triangles!", ["G 56 132 96 132 82 92", "P 82 92 130 92 96 132", "L 130 92 144 132"]],
  ["A seat on top.", ["L 82 92 80 80", "E 78 76 12 4"]],
  ["Handlebars at the front.", ["L 130 92 126 74", "L 118 72 134 72"]],
  ["A pedal in the middle.", ["C 96 132 7", "L 90 140 102 124"]]
], [["Are both wheels the same size?", 0], ["Is the frame made of triangles?", 2], ["Is the seat on top?", 3]],
  "Ring ring! You drew a whole bicycle!");

/* ---------------- Faces ---------------- */
L("smile", "Big Smile", "Faces", 1, "😃", [
  ["Draw a big round face.", ["C 100 100 56"]],
  ["Two eyes up high.", ["C* 80 86 7", "C* 120 86 7"]],
  ["A BIG smile. Like a U!", ["A 100 104 28 20 160"]],
  ["Two eyebrows over the eyes.", ["A 80 82 12 220 320", "A 120 82 12 220 320"]],
  ["Two rosy cheeks!", ["C 66 116 8", "C 134 116 8"]]
], [["Is the face round?", 0], ["Are the eyes side by side?", 1], ["Is the smile like a U?", 2]],
  "You made me smile! So happy!");

L("sleepy", "Sleepy Face", "Faces", 2, "😴", [
  ["Draw a big round face.", ["C 100 100 54"]],
  ["Two sleepy eyes. Curves going DOWN.", ["A 80 90 10 20 160", "A 120 90 10 20 160"]],
  ["A small round mouth. Like an O!", ["E 100 130 8 10"]],
  ["Two pink cheeks.", ["C 68 114 7", "C 132 114 7"]],
  ["A big Z. Nap time!", ["P 140 30 164 30 140 54 164 54"]]
], [["Is the face round?", 0], ["Are the eyes curves?", 1], ["Is the mouth small?", 2]],
  "Yawn... what a cute sleepy face!");

/* ---------------- Fun ---------------- */
L("heart", "Love Heart", "Fun", 1, "❤️", [
  ["Two bumps on top. Like hills!", ["A 78 82 22 180 360", "A 122 82 22 180 360"]],
  ["Two lines go down. They meet!", ["Q 56 82 62 124 100 162", "Q 144 82 138 124 100 162"]],
  ["A shiny spot inside.", ["Q 70 86 72 74 84 70"]],
  ["Add a happy face!", ["C* 88 102 4", "C* 112 102 4", "A 100 110 10 20 160"]]
], [["Are there two bumps on top?", 0], ["Is there a point at the bottom?", 1], ["Is the heart smiling?", 3]],
  "Aww! Your heart is full of love!");

L("star", "Shiny Star", "Fun", 2, "⭐", [
  ["Draw a star. Five points!", ["S 100 104 64 28 5"]],
  ["Two eyes inside.", ["C* 88 100 5", "C* 112 100 5"]],
  ["A happy smile.", ["A 100 110 10 20 160"]],
  ["Tiny stars all around.", ["S 36 40 10 4 5", "S 166 44 8 3.5 5", "S 40 168 8 3.5 5", "S 164 164 10 4 5"]]
], [["Does the star have five points?", 0], ["Can you see the eyes?", 1], ["Are there tiny stars around?", 3]],
  "You are a STAR! So shiny!");

L("crown", "King Crown", "Fun", 2, "👑", [
  ["Draw a long box. The band!", ["R 46 126 108 32 6"]],
  ["Three points go UP.", ["P 46 126 52 72 78 104 100 60 122 104 148 72 154 126"]],
  ["A ball on each point.", ["C 52 66 6", "C 100 54 6", "C 148 66 6"]],
  ["Three jewels on the band.", ["C 72 142 6", "E 100 142 8 10", "C 128 142 6"]]
], [["Is the band flat at the bottom?", 0], ["Are there three points?", 1], ["Can you see jewels?", 3]],
  "A royal crown for a royal artist!");

L("rainbow", "Rainbow", "Fun", 2, "🌈", [
  ["Draw a big arch. Like a bridge!", ["A 100 140 70 180 360"]],
  ["One more arch inside it.", ["A 100 140 56 180 360"]],
  ["Two more arches. Smaller!", ["A 100 140 42 180 360", "A 100 140 28 180 360"]],
  ["Two clouds at the ends.", ["K 32 144 24 14 6", "K 168 144 24 14 6"]]
], [["Is the first arch the biggest?", 0], ["Are the arches inside each other?", 2], ["Are there clouds at both ends?", 3]],
  "A rainbow! So many happy colours!");

L("house", "My House", "Fun", 1, "🏠", [
  ["Draw a big square. The house!", ["R 50 92 100 84 2"]],
  ["A triangle roof on top!", ["G 40 94 100 40 160 94"]],
  ["A door in the middle.", ["R 88 130 24 46 3", "C* 106 154 2"]],
  ["Two windows with crosses.", ["R 60 108 20 20 2", "R 120 108 20 20 2", "L 70 108 70 128", "L 60 118 80 118", "L 130 108 130 128", "L 120 118 140 118"]],
  ["A chimney with smoke!", ["P 124 62 124 46 138 46 138 74", "K 132 30 10 7 5"]]
], [["Is the roof on top?", 1], ["Is the door in the middle?", 2], ["Can you see two windows?", 3]],
  "Home sweet home! Lovely house!");

L("snowman", "Snowman", "Fun", 1, "⛄", [
  ["Draw a BIG circle at the bottom.", ["C 100 140 40"]],
  ["A smaller circle on top.", ["C 100 76 28"]],
  ["Two eyes. A carrot nose!", ["C* 92 70 3", "C* 108 70 3", "G 100 76 124 80 100 84"]],
  ["Stick arms on both sides.", ["P 72 108 42 90 32 94", "L 42 90 38 80", "P 128 108 158 90 168 94", "L 158 90 162 80"]],
  ["Buttons down the middle.", ["C* 100 118 4", "C* 100 136 4", "C* 100 154 4"]],
  ["A hat on the head!", ["R 82 28 36 22 2", "L 72 50 128 50"]]
], [["Is the bottom circle the biggest?", 0], ["Can you see the carrot nose?", 2], ["Are there arms on both sides?", 3]],
  "Brrr! A cool snowman friend!");

/* ---------------- ABC 123 ---------------- */
L("lettera", "Letter A", "ABC 123", 1, "🅰️", [
  ["Start at the TOP. Slide down left!", ["L 100 36 56 164"]],
  ["Go back to the top. Slide down right!", ["L 100 36 144 164"]],
  ["A line across the middle!", ["L 74 112 126 112"]]
], [["Do the lines meet at the top?", 0], ["Are both legs on the floor?", 1], ["Is the line in the middle?", 2]],
  "A is for apple! You wrote the letter A!");

L("num1", "Number One", "ABC 123", 1, "1️⃣", [
  ["One tall line. Go straight down!", ["L 108 36 108 164"]],
  ["A little nose at the top.", ["L 108 36 80 60"]],
  ["A flat floor at the bottom.", ["L 80 164 136 164"]]
], [["Is the line straight?", 0], ["Is there a nose at the top?", 1], ["Is there a floor at the bottom?", 2]],
  "One! You drew the number one!");

L("num2", "Number Two", "ABC 123", 2, "2️⃣", [
  ["A round hook at the top.", ["A 100 76 32 200 380"]],
  ["Slide down to the corner.", ["L 130 87 68 164"]],
  ["A flat line at the bottom.", ["L 68 164 136 164"]]
], [["Is the top round?", 0], ["Does the line slide down?", 1], ["Is the bottom flat?", 2]],
  "Two! Great job with number two!");

var CATEGORIES = ["Animals", "Nature", "Space", "Food", "Vehicles", "Faces", "Fun", "ABC 123"];
var CAT_EMOJI = { "Animals": "🐾", "Nature": "🌳", "Space": "🚀", "Food": "🍕", "Vehicles": "🚌", "Faces": "😊", "Fun": "🎈", "ABC 123": "🔤", "Mine": "✏️" };
