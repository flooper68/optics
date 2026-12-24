import { METHODS17 } from './scripts2.ts'; import { PAPERS } from './scripts3.ts';
/** Six lectures. Each beat: [spoken sentence(s), what moves on screen meanwhile]. */
export type Beat = [say: string, show: string]; export type Chapter = { title: string; beats: Beat[] }; export type Lecture = { id: string; title: string; question: string; credit?: string; chapters: Chapter[] };
export const LECTURES: Lecture[] = [
{ id: 'vcsel', title: 'How a laser finds its colour', question: 'A surface-emitting laser, one round trip at a time', chapters: [
  { title: 'The question', beats: [
    ['This laser is thinner than a hair. It is a stack of 115 layers, and it shines straight up, out of its chip.', 'The real layer stack builds up from below, then a beam leaves on top. A scale bar of 1 µm.'],
    ['All its light comes from one sheet in the middle, only five nanometres thick.', 'Zoom into the middle until the thin sheet glows.'],
    ['Two questions. Which colour will it shine in? And how hard must we drive that sheet before the laser starts?', 'The two questions appear as labels: Colour? Drive?'] ] },
  { title: 'A mirror made of echoes', beats: [
    ['Start with the mirrors. A single boundary between two of these materials sends back less than half a percent of the light.', 'A wave packet meets one boundary; a tiny echo returns. Label 0.46 %.'],
    ['So we use many boundaries, spaced so that every echo comes back in step. Then the small echoes add up.', 'Many boundaries; small echo arrows line up head to tail and form one long arrow.'],
    ['With 24 pairs of layers above the sheet, and 30 below, both mirrors reflect more than 99.8 percent.', 'Curve of reflection against number of pairs (solved), dots at 24 and 30.'] ] },
  { title: 'One round trip', beats: [
    ['Now follow one wave between the two mirrors. Up, down, and back to where it started.', 'A wave packet travels up, reflects, travels down, reflects, returns to the sheet.'],
    ['We can draw that whole trip as one arrow. Its length tells us how much of the wave is left. Its angle tells us how far out of step it comes back.', 'The arrow appears in a circle of radius 1; length and angle are marked one after the other.'],
    ['Change the wavelength, and the arrow turns. Only when it points straight ahead does the wave come back in step, and support itself.', 'Wavelength slider moves; the arrow follows the solved values; next to it the returning wave slides against the starting wave.'],
    ['Among all the colours these mirrors reflect well, that happens only once, at 980.98 nanometres. That is its colour. We have the first answer.', 'Arrow locks to straight ahead; standing wave (solved) lights up in the stack.'] ] },
  { title: 'Gain against loss', beats: [
    ['But look closely at the tip of the arrow. It is a little too short. On every trip, about a tenth of a percent of the wave is lost.', 'Zoom at the tip: 0.9988 against 1.'],
    ['That sounds like nothing. But after some four hundred trips, about two thirds of the light is gone. And that takes only twelve trillionths of a second.', 'A trip counter runs next to the decay curve of the light energy, marked at 12 ps and 420 trips.'],
    ['Now drive the sheet with current. It adds a little light on every pass. We call this gain, and it makes the arrow grow.', 'Drive slider rises, sheet glows brighter, arrow tip moves to 1, decay curve flattens.'],
    ['When the arrow reaches full length, gain and loss are equal, and the light no longer dies. This is the threshold. So here is our second answer. The sheet must give back that tenth of a percent on every trip.', 'Tip touches the circle; decay curve becomes flat; label Threshold.'] ] },
  { title: 'A real laser is round', beats: [
    ['A real laser is not endlessly wide. A ring of oxide in one layer keeps the light near the middle.', 'Cut through the round laser with the ring of oxide.'],
    ['Its wave is a mixture of many simple waves, so one arrow is no longer enough. We need a whole table of them, a matrix, and we search for the pattern that comes back unchanged.', 'The arrow multiplies into a grid of arrows; a mixture bar chart goes in and comes out with the same shape.'],
    ['Here is that pattern. It is brightest on the axis, right at the sheet. The ring also shifts the colour a little, from 980.98 to 980.58 nanometres.', 'Solved field map of the 6 µm laser; the colour label runs from 980.98 to 980.58.'],
    ['Make the opening half as wide, from six micrometres to three, and the laser needs twice the gain. More of the wave now spills over the edge, where the sheet takes light instead of giving it.', 'Curve of threshold gain against opening (solved), dot moves from 6 to 3 µm; inset: the wave spills past the opening.'] ] },
  { title: 'Is it right?', beats: [
    ['Another group calculated the same round laser with a different method. They found 980.587 nanometres. We get 980.581.', 'The two numbers next to each other, on a fine scale.'],
    ['So remember the arrow. Its angle gives the colour. Its length gives the threshold.', 'The arrow returns, angle and length light up in turn.'] ] } ] },
{ id: 'dipoles', title: 'Where the light in a laser comes from', question: 'Dipoles between two mirrors', chapters: [
  { title: 'A tiny aerial', beats: [
    ['A laser has a favourite colour. But who makes its very first light?', 'Laser stack, dark; then one spot in the sheet flashes.'],
    ['It is an electron that drops to a lower energy. For the light around it, it acts like a tiny aerial, swinging back and forth. This is called a dipole.', 'Electron drops between two levels; becomes a swinging arrow that sends out rings.'],
    ['How much light does it give, and where does that light go? The surprise is that this depends on what stands around it.', 'Rings spread; a mirror slides in from below.'] ] },
  { title: 'Meeting its own echo', beats: [
    ['Put a mirror next to it. Some of its light comes back, and meets the dipole again.', 'Rings reflect from the mirror and pass over the dipole.'],
    ['The echo pushes on the swinging dipole. If it pushes against the swing, the dipole has to work harder, and gives off more light. If it pushes along with the swing, the dipole gives off less.', 'Two distances next to each other. The dipole swings equally far; a small force arrow of the echo points against or along its motion; strong and weak pattern.'],
    ['Move the dipole, and the echo arrives earlier or later. So its power rises and falls with the distance from the mirror. This is the Purcell effect.', 'Curve of power against distance, dot moves with the dipole.'] ] },
  { title: 'One direction at a time', beats: [
    ['In our laser there are more than a hundred layers, and echoes from every one of them. We cannot follow them all.', 'Echoes multiply between layers until the picture is a mess.'],
    ['Here is the trick. Split the light into plane waves, one for each direction, and solve one direction at a time.', 'Round waves split into a fan of straight waves; one is kept.'],
    ['For one direction, all the layers above boil down to a single number. It says how much magnetic field goes with a given electric field. We call it Y. Think of it as an arrow. Its direction tells us the timing between the two fields.', 'The layers above shrink into a box labelled Y above; same below.'],
    ['The dipole becomes simple too. It acts like a thin, flat sheet of current. Across this sheet, the electric field stays the same, but the magnetic field jumps, by exactly that current.', 'Plot of E (smooth) and H (jump J) across the sheet.'],
    ['That gives one short equation. The current equals Y above plus Y below, times the electric field.', 'J = (Y above + Y below) · E is put together from the parts on screen.'],
    ['Solve it for the field. The current has to work against that field, and this work is the light sent into that direction. Then add up all the directions.', 'J and E as opposite arrows; the direction sweeps from 0 to 90 degrees and fills the solved curve.'] ] },
  { title: 'What the mirrors really do', beats: [
    ['Now the result for our laser. The total light changes by less than a fifth. The mirrors favour only a few directions, and there are many others.', 'Curve of total power against wavelength (solved), band 0.87 to 1.16.'],
    ['But look where it goes. In a bare chip, less than two parts in ten thousand leave straight up, within five degrees.', 'Polar plot of a bare chip: a faint wide lobe on top, most light stays inside.'],
    ['Between the mirrors it is more than seven percent. That is over four hundred times as much.', 'Polar plot turns into a needle; counter 0.016 % to 7.4 %.'],
    ['Why? Straight up, all the echoes come back in step. The two Ys almost cancel, and a small current makes a very large field.', 'J = (Y above + Y below) · E returns; the bracket shrinks, E grows, the needle appears.'],
    ['But only for the right colour. Two nanometres longer, and the beam is gone. Two nanometres shorter, and it opens into a hollow cone.', 'The wavelength moves up, the needle vanishes; moves down, the needle splits into two lobes at 12 degrees (solved).'] ] },
  { title: 'From glow to laser', beats: [
    ['One last step. Let the light itself drive the sheet. The stronger the field, the stronger the current. That is gain.', 'J = gain · E replaces J in the equation; loop arrow from field to current.'],
    ['Then the field cancels out of the equation. Light can last without a source when Y above plus Y below equals the gain.', 'E is crossed out on both sides; curves of real and imaginary part, crossing marked.'],
    ['For our laser that happens at 980.98 nanometres. In another film, we follow a wave on its round trip between the mirrors, and find the same colour. Two different ideas, one answer.', 'Both results on one scale fall on the same line.'],
    ['So a dipole never shines alone. What stands around it decides how much light it gives and, above all, where it goes.', 'Dipole, echo, needle in one picture.'] ] } ] },
{ id: 'grating-mirror', title: 'One layer that does the work of sixty', question: 'Mirrors made of silicon bars', chapters: [
  { title: 'A surprising mirror', beats: [
    ['This mirror is a stack of sixty layers, about seven micrometres thick.', 'Bragg stack for 1550 nm drawn to scale.'],
    ['And this one is a single row of silicon bars, less than a tenth as thick. Yet it reflects 99.99 percent of the light.', 'The row of bars at the same scale next to it; reflection counter.'],
    ['The bars have gaps between them. So why does the light not simply go through?', 'A wave comes in from above and stops at the bars.'] ] },
  { title: 'Only two ways out', beats: [
    ['Look at the sizes first. The light has a wavelength of 1550 nanometres. The bars repeat every 642.', 'One wavelength drawn next to the period.'],
    ['A row of bars can send light sideways only if neighbouring waves end up a whole wavelength apart. Here the bars are too close together for that.', 'Two neighbouring bars send waves; path difference at the flattest angle is shorter than one wavelength.'],
    ['So the light has two ways out. Straight on, or straight back. If we block the first, everything must take the second.', 'Two arrows; the lower one is crossed out, the upper one grows.'] ] },
  { title: 'Two waves that cancel', beats: [
    ['Now look inside the bars. Light can cross them in two patterns. One runs almost only in the silicon, and is slow. The other runs mostly in the gaps, and is fast.', 'Two solved mode shapes across one period, each running down at its own speed.'],
    ['They start almost together at the top. By the bottom, the slow one has fallen behind by about half a wave.', 'Two waves run down 420 nm; phase meter turns to 0.56 of a wave.'],
    ['So where one pushes, the other pulls. They do not cancel at every point, but on average they do. And only the average can travel straight on. So nothing gets through, and the light turns back.', 'Both patterns at the bottom, each with its average as a bar, equal and opposite; the reflected wave grows above.'] ] },
  { title: 'Getting the numbers', beats: [
    ['To calculate this, we write both the bars and the light as sums of smooth waves. This is the Fourier modal method.', 'Bars are rebuilt from 1, 3, 9, 25 waves.'],
    ['It finds the patterns inside the bars, matches the fields at both surfaces, and out comes the reflection.', 'Three steps light up in order: patterns, match, reflection.'],
    ['Here is the solved field in motion. Above the bars, the wave going in and the wave coming back form a standing wave. Below, it is dark.', 'Animated solved field over several periods.'] ] },
  { title: 'Why a laser needs a gap', beats: [
    ['Now we want to use this mirror in a laser. We put the bars straight onto the semiconductor, and we lose 0.8 percent. For a laser, that is a lot.', 'Bars on the semiconductor; loss counter 0.81 %.'],
    ['Here is why. Inside the semiconductor, the wavelength shrinks to 490 nanometres. Now the bars are far enough apart to send light sideways. That is a third way out. It also upsets the balance of our two waves, so a little light slips through.', 'The wavelength shrinks next to the period; side waves open up in the solved field; the loss splits into 0.43 % sideways and 0.38 % straight through.'],
    ['The cure is a gap of air. In air, the sideways waves cannot travel. They fade within a fraction of a micrometre.', 'Bars lift off; side waves decay in the gap.'],
    ['Even a small gap helps a lot. With the 750 nanometres of a published design, only 0.006 percent is lost. That is more than a hundred times less.', 'Solved curve of loss against gap on a logarithmic axis, dot moves from 0 to 750 nm; the small bump there is visible.'] ] },
  { title: 'Is it right?', beats: [
    ['A published study finds the same. About 0.8 percent is lost without the gap, and about 0.006 percent with it.', 'Published points on our curve, with their decibel values as small labels.'],
    ['So sixty layers add up sixty small echoes. The bars need just two waves that cancel.', 'Both mirrors next to each other again, with their principle.'] ] } ] },
{ id: 'crystal-slab', title: 'Light trapped in a leaky film', question: 'A photonic crystal slab and its resonance', chapters: [
  { title: 'A strange jump', beats: [
    ['Here is a thin film with a regular pattern of holes. In this range of colours, it does nothing special. It reflects some light and lets the rest through.', 'Film in 3D-like view; reflection curve is drawn slowly from the left.'],
    ['But at one exact colour, the reflection suddenly jumps. What happens there?', 'The curve reaches the narrow resonance; zoom.'] ] },
  { title: 'The trap', beats: [
    ['Take the holes away for a moment. Light that runs along inside the film hits its surface at a flat angle. It cannot get out, so the film guides it.', 'A ray zigzags inside a plain film.'],
    ['For the same reason, light from outside cannot be caught. Inside the film it is always too steep, so it passes straight through.', 'Outside wave passes through; guided wave runs along; no exchange.'] ] },
  { title: 'The holes open a door', beats: [
    ['Now put the holes back. Every hole scatters a little light. If their spacing fits the wave, all these small pushes add up.', 'Holes appear; small wavelets add up in one direction.'],
    ['So at the right colour and angle, light from outside can enter the trap. And through the same door, trapped light leaks out again, a little on every step. This is called a resonance.', 'Outside wave feeds the guided wave; guided wave leaks upwards and downwards.'] ] },
  { title: 'Two paths', beats: [
    ['That gives the light two paths. On the direct one, it bounces off the film or goes straight through. The detour goes in, along the film, and comes out late, on both sides.', 'The direct path splits up and down; the detour leaks out up and down, with a delay.'],
    ['Above the film, the two meet and add up. We can draw them as two arrows. The direct one hardly changes.', 'Two arrows, head to tail; the sum is the light that comes back.'],
    ['The detour is like a swing. Push it slowly, and it follows you. Push it too fast, and it moves against you. So as we pass the resonance, the detour arrow grows and swings around by half a turn.', 'A pushed swing below and above its own rhythm, next to the arrow running around its circle.'],
    ['Getting into the film and out again turns the arrow too. So here, below the resonance, the two work against each other. Above it, they help each other. That is why the curve first dips and then jumps up. This lopsided shape is called a Fano resonance.', 'The length of the sum draws the Fano curve, frequency from left to right, dip first.'] ] },
  { title: 'Getting the numbers', beats: [
    ['To measure the resonance, we solve the film for many frequencies, one by one. The method builds the light from many simple waves.', 'Solved points appear along the curve.'],
    ['Then we lay a smooth curve through the points. It tells us two things. Where the resonance sits, and how wide it is.', 'Fit slides into place through the points; position and width are marked.'],
    ['The narrower the line, the longer the light stays. Here it swings more than 150 times before most of it has leaked away.', 'Decaying oscillation; counter of swings to 156.'],
    ['In that time it builds up. At its strongest point, the field inside the film is eleven times the field that comes in.', 'Solved field off resonance, then on resonance, same scale.'] ] },
  { title: 'Is it right?', beats: [
    ['Another group found this resonance in a completely different way, without any light from outside. Their position and ours agree to better than two parts in ten thousand.', 'Two marks on the frequency axis: 0.69237 and 0.69248.'],
    ['Such films make very sharp filters, sensors and lasers. And all of them rest on three things. A trap for light. A small leak. And two paths that add up.', 'The three pictures light up in turn.'] ] } ] },
{ id: 'solar-cell', title: 'More current from less material', question: 'A solar cell made of nanowires', chapters: [
  { title: 'Counting photons', beats: [
    ['Sunlight arrives as a stream of photons. Each photon that is absorbed can free one electron. So to get current, we have to catch photons.', 'Photons fall on a surface; some free an electron.'],
    ['Here they are, sorted by colour. Our material, indium phosphide, can use everything up to 922 nanometres.', 'Photon spectrum in sunlight (measured), coloured; edge at 922 nm.'],
    ['If it caught them all, every square centimetre would give 31 milliamperes. That is the most we can hope for.', 'Area under the curve fills; counter to 31.0.'] ] },
  { title: 'A solid film', beats: [
    ['First try: a solid film, 2.3 micrometres thick. It gives only 20.6.', 'Film; area under its absorption fills; counter 20.6.'],
    ['Would a thicker film help? Hardly. The film already absorbs almost everything that gets in. The problem is the light that never gets in. About a third bounces off the surface.', 'Thickness slider: current stays flat; reflected light is highlighted.'] ] },
  { title: 'Take most of it away', beats: [
    ['So let us do something strange. We cut the film into standing wires, 185 nanometres wide, and throw away 78 percent of the material.', 'Film turns into wires; material bar falls to 22 %.'],
    ['The current goes up, to 29.', 'Counter climbs from 20.6 to 29.1.'],
    ['And this is not a small effect. Melt these wires into a flat film, and it would give only 18.7. So how can less material catch more light?', 'Wires melt into a film half a micrometre thick; three bars 20.6, 29.1, 18.7.'],
    ['First, the surface is no longer a hard step. Light meets a mixture of wires and air, which is closer to air itself. So much less bounces off.', 'Index profile: hard step against soft step; reflected arrows shrink; solved reflection curves.'],
    ['Second, every wire works like an optical fibre. Light bends towards the denser material, so the wire also pulls in light that falls next to it. The wires fill only 22 percent of the area, but they catch 94 percent of the light they can use.', 'Solved intensity in and around a wire; flow lines bend into the wire; 22 % against 94 %.'] ] },
  { title: 'Getting the numbers', beats: [
    ['How do we calculate the current? Take one colour, and solve for the light in one wire, with the same wire repeated next to it again and again.', 'One unit cell repeats; solved field moves.'],
    ['What comes in, minus what is reflected, minus what passes through. The rest was absorbed.', 'Bar of 100 % is split into three parts.'],
    ['Multiply that by the number of photons of this colour. Do the same for 63 colours, and add it all up.', 'The colour marker runs through the spectrum; the area and the counter grow with it.'] ] },
  { title: 'Is it right?', beats: [
    ['Another group calculated 29.2 milliamperes for the same wires. We get 29.1.', 'Both values on one scale, together with the limit of 31.'],
    ['One warning. We counted one electron for every absorbed photon. A real cell loses some on the way, so this is an upper limit.', 'Some electrons get lost on their way to the contact.'],
    ['Still, the lesson holds. Do not only ask how well a material absorbs. Ask how the light gets in, and how to keep it there.', 'Film and wires next to each other with 20.6 and 29.1.'] ] } ] },
{ id: 'templates', title: 'Four ideas behind twenty devices', question: 'A tour of the templates', credit: 'Open a template in the editor and change it yourself', chapters: [
  { title: 'Twenty devices', beats: [
    ['What do a tiny laser, a moth’s eye and a solar cell have in common? They are three of the twenty templates in the editor, and they look very different.', 'These three first, then all twenty fly in.'],
    ['But you do not need to learn twenty things. Four ideas explain almost all of them.', 'The drawings sort themselves into four groups.'] ] },
  { title: 'Idea one: echoes', beats: [
    ['The first idea is echoes. Every boundary sends back a little light, and the thickness of the layer decides when that light returns.', 'Two echoes from a layer; the thickness changes and the second echo shifts.'],
    ['When the echoes are in step, they add up to a mirror. When they are opposite, they cancel, and the surface hardly reflects at all.', 'Solved spectra: Bragg mirror and three-layer coating.'],
    ['One such mirror reflects a whole range of colours. But put a gap between two of them, and just one of those colours gets through. That is a filter.', 'The wide band of the mirror first, then the narrow peak inside it (solved).'] ] },
  { title: 'Idea two: directions', beats: [
    ['The second idea is directions. A repeating pattern sends light only where the waves from all its teeth arrive in step.', 'Waves from several teeth; at some angles the fronts line up.'],
    ['The spacing of the teeth sets those directions. Their shape decides how much light goes into each. A saw tooth works like a tiny prism. It bends the light towards one of them, and almost eighty percent goes there.', 'Solved field of the blazed grating; bars of the orders.'] ] },
  { title: 'Idea three: averages', beats: [
    ['Now make the pattern much finer than the wave. This is the third idea. The light no longer sees the details. It only feels their average.', 'Stripes get finer until they blend into a uniform grey.'],
    ['Small cones, for example, blend smoothly from air into glass. There is no step, so almost nothing is reflected.', 'Moth-eye cones, index profile rises smoothly; solved reflection against a plain surface.'],
    ['The average can even depend on direction. The field of light swings sideways, and that direction is called its polarization. Take a grid of thin metal wires.', 'A wave with its swing direction; the wire grid turns into view.'],
    ['If the field swings along the wires, electrons can run freely, and the grid acts like a metal mirror. If it swings across them, the electrons are stuck, and the light goes through.', 'Electrons run along the wire or stop at its edge; solved transmission of both.'] ] },
  { title: 'Idea four: resonance', beats: [
    ['The last idea is resonance. If light comes back to where it started, and in step, it builds up, like a child on a swing.', 'Light circulates; its height grows with every pass; a swing next to it.'],
    ['That happens only near one colour. A film with a shallow grating, for example, reflects a band just a few nanometres wide.', 'Solved reflection of the guided-mode filter.'],
    ['The filter from idea one works this way too, with light caught between two mirrors. In a silicon sphere, the light runs around inside. In a gold disc, it is the electrons that swing. What holds the light is different, but the idea is the same.', 'Filter, sphere, disc, each with what swings inside.'] ] },
  { title: 'Try it yourself', beats: [
    ['So open a template, and change one size. Before you look at the curve, ask which of the four ideas you are changing, and what should happen.', 'A slider moves; the curve waits, then follows.'],
    ['Then let a second method solve the same thing. If two very different methods agree, you can trust the result a good deal more.', 'Two curves from two methods fall on top of each other.'],
    ['Echoes, directions, averages, resonance. Behind all four is one simple fact. Light is a wave, and waves add up. Now you have twenty devices to try it on.', 'The four groups light up in turn, then merge into two waves that add up.'] ] } ] },
];
LECTURES.push(...METHODS17, ...PAPERS);
const words = (s: string) => s.split(/\s+/).length;
if (import.meta.main) for (const l of LECTURES) { const b = l.chapters.flatMap(c => c.beats), w = b.reduce((a, x) => a + words(x[0]), 0); console.log(l.id, l.chapters.length, 'chapters', b.length, 'beats', w, 'words', b.reduce((a, x) => a + x[0].length, 0), 'characters ~', (w / 150).toFixed(1), 'min'); }
