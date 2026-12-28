import type { Lecture } from './scripts.ts';
/** Four lectures on papers. */
export const PAPERS: Lecture[] = [
{ id: 'omnidirectional-mirror', title: 'A mirror for every angle', question: 'Nine thin layers, no metal', chapters: [
  { title: 'The problem', beats: [
    ['The mirror in your bathroom works at every angle. There is metal behind the glass, and metal always swallows a little of the light.', 'Mirror with rays from several angles; a little light is lost in the metal.'],
    ['Layers of clear material can reflect light without any metal. But tilt such a mirror, and light usually slips through.', 'Solved: 40 layers of weak contrast, reflection against angle collapses.'],
    ['In 1998, Yoel Fink and six colleagues built one that works at every angle, for infrared light. It has only nine layers. How?', 'The nine layers build up; rays from all sides come back.'] ] },
  { title: 'Echoes in step', beats: [
    ['Start with a single boundary, between tellurium and plastic. It sends back 23 percent of the light.', 'One boundary with an incoming and a reflected ray.'],
    ['Now add more boundaries. If the layers have the right thickness, all the echoes come back in step, and they add up. One layer reflects 74 percent. Three reflect 96. And nine reflect 99.99.', 'Layers are added; echoes line up; counter.'],
    ['This works for a whole range of wavelengths. Light in this range fades inside the stack and cannot pass. The range is called the gap.', 'Solved spectrum with the gap shaded; field fading with depth.'] ] },
  { title: 'Two dangers', beats: [
    ['Now tilt the light. The gap moves to shorter wavelengths. If it moves too far, there is no wavelength left that is reflected at every angle.', 'Solved gap against angle for weak contrast: no common band.'],
    ['The second danger is worse. Light swings sideways as it travels, and it can do that in two directions. For one of them, there is an angle at which a boundary reflects nothing at all. It is called the Brewster angle. There, even a thousand layers would not help.', 'Reflection of one boundary against the angle in the plastic falls to zero at 71°.'] ] },
  { title: 'The way out', beats: [
    ['But look what happens when light enters from air. It bends. Even light that only skims the surface ends up at no more than 39 degrees in the plastic.', 'Fan of rays in air is squeezed into a cone of 39°.'],
    ['The Brewster angle is at 71 degrees. Light from outside can never get there.', 'The Brewster direction lies outside the cone.'],
    ['The gap still moves. But tellurium and plastic are so different that the gap is very wide. One part of it is shared by all angles, from about 10 to 15 micrometres.', 'Solved gap against angle for both polarizations; the common band stays free.'] ] },
  { title: 'Is it right?', beats: [
    ['Here is the solved reflection, straight on, at 45, and at 80 degrees. Between about 10 and 13 micrometres, every curve stays above 99 percent. Nine layers are not endless, so near 15 micrometres a little light gets through.', 'Five solved curves; common band is marked.'],
    ['The paper gives the width of the shared band as 5.6 micrometres, from a simplified formula. The same formula gives us 5.7. The exact width is 5.2.', 'Three bars on one scale.'],
    ['The real mirror also absorbed a little light in the plastic. Our calculation leaves that out, and so did theirs.', 'Two notches near 13 and 14 µm drawn as a sketch.'],
    ['So two things make this mirror work. The gap is so wide that a part of it stays at every angle. And the weak spot lies where light from outside can never get.', 'Cone and Brewster direction, final picture.'] ] } ] },
{ id: 'broadband-grating', title: 'A mirror thinner than its light', question: 'One row of silicon bars on oxide', chapters: [
  { title: 'The question', beats: [
    ['This mirror is a single row of silicon bars, less than half a micrometre high. The light that hits it has a wavelength more than three times as long. And yet almost nothing gets through.', 'Solved field in motion above and below the bars.'],
    ['Between the bars there is nothing but air. So why does the light not simply pass?', 'Zoom towards the slits; question mark.'] ] },
  { title: 'Straight on', beats: [
    ['Inside the bars, the light splits into two waves. One runs mostly in the silicon, and it is slow. The other runs mostly in the air, and it is fast.', 'Shapes of the two waves; they run down side by side.'],
    ['When they arrive at the bottom, the slow wave is more than half a wave behind. Together with the light that bounces up and down inside the bars, they cancel straight below. This way out is closed.', 'Two waves arrive out of step; sum below is flat.'] ] },
  { title: 'Sideways', beats: [
    ['But there is a second way out. A row of bars can also send light sideways. For that, the waves from neighbouring bars must line up. They only do that if the wavelength is shorter than the spacing.', 'Wavelets from bars; line up only for the short wave.'],
    ['In air and in oxide, this light is too long. But silicon squeezes the wavelength to less than a third. There it fits.', 'Three rulers: 1550, 1054, 445 nm against 700 nm spacing.'],
    ['So if the bars stand directly on silicon, 74 percent of the light escapes sideways into the chip. Only 14 percent comes back.', 'Solved field without oxide, with power bars.'] ] },
  { title: 'The layer below', beats: [
    ['Now we slide a layer of oxide in between. There, the sideways waves cannot travel. They fade. After every 150 nanometres, only about a third is left.', 'Oxide grows; sideways waves fade.'],
    ['If the oxide is thin, most of the light still jumps across. With 100 nanometres, 32 percent is reflected. With 300, it is 95. With 500, more than 99.', 'Solved reflection against oxide thickness.'] ] },
  { title: 'Is it right?', beats: [
    ['The mirror works for a wide band of wavelengths. With 500 nanometres of oxide, it reflects more than 99 percent from 1.38 to 1.71 micrometres. With thicker oxide, the band is even wider.', 'Two solved spectra with their bands.'],
    ['The inventors printed their numbers in a patent. For the first mirror, 1.4 to 1.7. For the second, 1.33 to 1.80. Ours agree. But the thickness of the thicker oxide is not printed. We chose the value that fits best. A little more or less changes almost nothing.', 'Bands on one scale; the chosen value is marked.'],
    ['One limit remains. All this is for light that arrives straight on, and swings across the bars. If it swings along the bars, only 29 percent comes back.', 'Two views from above, with the direction of the swing.'],
    ['So there are two ways out, and both are closed. The bars stop the light that goes straight on. The oxide stops the light that goes sideways.', 'Both ways are closed one after the other.'] ] } ] },
{ id: 'trapped-light', title: 'Light that cannot leave', question: 'A trap without walls', chapters: [
  { title: 'A line that vanishes', beats: [
    ['Here is a very thin film inside glass, full of tiny holes. Light can run along inside it. But the holes let it leak out, a little at every step.', 'Film with holes; wave runs along and leaks.'],
    ['The leak leaves a mark. At one exact colour, the reflection of the film has a sharp line. Now we tilt the light. The line moves, it gets thinner and thinner, and then it is gone.', 'Solved line at growing angles, window follows the line.'] ] },
  { title: 'What the line tells us', beats: [
    ['A thin line means a small leak. At 10 degrees, the light in the film swings about 770 times before most of it is lost.', 'Line at 10° next to a fading swing.'],
    ['At 35 degrees, it swings more than 150 thousand times.', 'Solved Q against angle, logarithmic; point climbs.'],
    ['And near 37 degrees, we find no limit. The light is still in the film, but it cannot get out. And no light from outside can get in.', 'Curve shoots up at 37°; both arrows are blocked.'] ] },
  { title: 'Why nothing leaves', beats: [
    ['There is no mirror around the film. So what holds the light? Every part of the film sends out a small wave. Outside, all of them add up to one.', 'Small waves from the film add up to one wave.'],
    ['In general, such a sum has a size and a delay. But this film looks the same upside down, and also after half a turn. That fixes the delay. What is left is an ordinary number, positive or negative.', 'Film is flipped; number line with a moving point.'],
    ['Say it is positive at 10 degrees. When we tilt the light, the small waves shift against each other. At 50 degrees, the sum is negative. So somewhere in between, it must be zero. There, the small waves cancel each other, and nothing leaves.', 'Solved amplitude of the leak crosses zero at 37°.'] ] },
  { title: 'A robust trap', beats: [
    ['That is why this trap is hard to destroy. Make the holes a little larger, and the trap does not disappear. It only moves, from 37 to 36 degrees.', 'Line shifts, still crosses zero.'],
    ['But take away the glass on one side. Now top and bottom are different, and there are two sums. They do not reach zero at the same angle, so a little light always leaks.', 'Solved Q of the film with air above: a hill of finite height.'] ] },
  { title: 'Is it right?', beats: [
    ['Chia Wei Hsu and colleagues built this film, and published it in 2013. In their measurement, the line vanishes near 35 degrees. We find 37. Holes that are ten nanometres wider would explain about half of that.', 'Both angles on one scale.'],
    ['In a real film, absorption takes some light away, and rough walls scatter a little of it out. But the main way out is closed.', 'Film with small losses inside, none outside.'],
    ['So light can be trapped without any walls. It is enough if everything that tries to leave cancels out.', 'Final picture: solved field in the film, dark outside.'] ] } ] },
{ id: 'magnetic-sphere', title: 'A magnet without iron', question: 'Light and a tiny ball of silicon', chapters: [
  { title: 'The question', beats: [
    ['Light is an electric field and a magnetic field that swing together. But almost every material only feels the electric one.', 'Light wave with both fields.'],
    ['This ball of silicon is less than half a micrometre across, and nothing in it is magnetic. But at one wavelength, it answers like a tiny magnet. How can that be?', 'Ball with scale; light arrives; magnet symbol.'] ] },
  { title: 'A ring of current', beats: [
    ['Silicon shortens the wave. This is infrared light, with a wavelength of 1663 nanometres. Inside, it shrinks to 480. That is just about the size of the ball.', 'Wave enters the ball and shrinks to 480 nm.'],
    ['So each half of the ball holds half a wave. When the electric field points up in the left half, it points down in the right half. Follow it around, and it runs in a circle.', 'Solved electric field as arrows, in motion.'],
    ['The charges in the silicon follow this field. That is a current in a ring. And a ring of current is a magnet.', 'Ring with moving charges; magnetic field through the middle.'],
    ['Here is the magnetic field from the calculation. In the middle of the ball, it is more than 17 times as strong as in the light that comes in.', 'Solved magnetic field, with the value in the middle.'] ] },
  { title: 'Three peaks', beats: [
    ['How strong is the answer? We count the light that the ball throws to all sides. At its best, that is almost ten times as much as falls on the ball itself.', 'Ball, its shadow, and the larger area of light it deflects.'],
    ['Here is the result for every wavelength. There are three peaks. The one on the right is our ring.', 'Solved curve is drawn; magnetic peak lights up.'],
    ['At the one in the middle, the charges just swing up and down, like in an antenna. And at the narrow one, there are two rings that turn in opposite directions.', 'Pictograms for the electric peak and the narrow peak.'] ] },
  { title: 'As strong as possible', beats: [
    ['A single tiny magnet or antenna cannot scatter as much light as it likes. There is a limit. It depends only on the wavelength, not on the size.', 'Limit curve over the solved magnetic part.'],
    ['The magnetic peak of our ball reaches this limit almost exactly.', 'The part touches the limit; numbers 24.95 and 24.96.'],
    ['Now make the same ball from glass. Glass shortens the wave much less, so no ring fits in. It scatters 75 times less light.', 'Glass ball; solved curves on one scale.'] ] },
  { title: 'Is it right?', beats: [
    ['Nine researchers calculated this curve in 2011. We read three peaks from their figure, at 1663, 1274, and 1153 nanometres. Ours are at 1663, 1274, and 1152.', 'Peaks as pairs on one scale.'],
    ['The real silicon ball would sit on something, and its index would change a little with the wavelength. We left both out.', 'Ball on a surface, sketch.'],
    ['But the idea stays the same. It takes no iron to make a magnet for light. It only takes a wave that is short enough to run in a circle.', 'Final picture: ring in the ball.'] ] } ] },
{ id: 'flat-lens', title: 'A lens without a curve', question: 'Equal fins, only turned', chapters: [
  { title: 'Two lenses', beats: [
    ['A glass lens is thick in the middle and thin at the edge. The glass holds the light up longer in the middle. That bends the wave, and all of it meets in one point.', 'Sketch: flat waves become curved ones and meet in the focus.'],
    ['This lens is flat. It is a forest of tiny fins. All of them have the same width, the same length, and the same height, only 600 nanometres. Just one thing is different from fin to fin: the way it points. How can that bend light?', 'Fins in perspective; height is marked; fins turn; question mark.'] ] },
  { title: 'A hand that goes round', beats: [
    ['The trick needs light of a special kind. In the simplest light, the electric field swings back and forth along one line. Here, it goes round, like the hand of a clock. This is called circular light.', 'Swinging arrow next to a clock hand.'],
    ['We can split this hand into two parts. One part swings along the fin. The other swings across it.', 'Clock over a fin from above; the two parts of the hand and their curves in time.'],
    ['Now both parts run down through the fin. More of the one along the fin is inside the solid material, so it is slower. When they come out, it is almost exactly half a wave behind.', 'Two solved fields side by side; below the fins they are opposite.'],
    ['Half a wave behind means upside down. So this part is flipped, and we see the hand as in a mirror. And in a mirror, a clock runs backwards.', 'The part along the fin is flipped; the hand becomes its mirror image and turns the other way.'] ] },
  { title: 'Turn the fin', beats: [
    ['Let us stop the clock for a moment, and turn the fin by 45 degrees. The mirror turns with it. And when you turn a mirror, the picture in it turns twice as far. The hand has moved by 90 degrees.', 'Frozen hand; fin and mirror line turn by 45°, the reflected hand by 90°.'],
    ['For a wave, a quarter of a turn is a quarter of a period. So by turning the fin, we can shift the wave. Half a turn of the fin shifts it by one whole period.', 'Angle of the fin runs from 0 to 180°, the wave shifts by one period.'] ] },
  { title: 'Bend the light', beats: [
    ['Put four fins in a row, and turn each one 45 degrees further than the last. Behind each fin, the wave is shifted by another quarter.', 'Four fins from above with their clocks.'],
    ['This is the calculated field. The shifted waves join up to a slope, and the light leaves at 24 degrees. 84 percent of all the light goes this way.', 'Solved field in motion with an arrow; bars for the shares.'],
    ['Near the middle of the lens, the light must bend only a little, so the direction changes slowly from fin to fin. Near the edge, it changes fast. About 430 thousand fins do this together, and the light meets in one point.', 'Lens from above with turning fins; waves meet in the focus (sketch).'] ] },
  { title: 'Is it right?', beats: [
    ['Mohammadreza Khorasaninejad and colleagues built three such lenses in 2016, one each for violet, green and red light. Their patent gives the size of the fins. It says that up to 95 percent of the light comes out turning the other way. We find 94, 94 and 87.', 'Three solved curves with their design wavelengths and the printed 95 %.'],
    ['One number is not exact in the patent. It gives the refractive index of the fins as about 2.4. With that number, the violet fin would reach only 72 percent. But they measured 86 percent for the whole violet lens. So we used a measured table instead.', 'Bars for the three fins with the table and with 2.4.'],
    ['A whole lens does worse than a single fin. For red light, they measured 66 percent. One reason is that the neighbours of a fin point in other directions. And towards the edge, fewer fins are left for each period. The slope becomes a rough staircase. In our calculation, the light that goes the right way falls from more than 70 to 63 percent.', 'Fin 87 %, lens 66 %; staircase with six, four and three steps and the calculated share of each.', { hold: 0.7 }],
    ['So a lens does not need a curve. Every fin turns the light into its mirror image. And the direction of the fin decides how far the wave is shifted.', 'Fins with their clocks and the light that meets in one point.'] ] } ] },
{ id: 'tiny-holes', title: 'Light through tiny holes', question: '14 percent open, 87 percent passes', chapters: [
  { title: 'Too narrow for light', beats: [
    ['Here is a film of silver, 320 nanometres thick. No light gets through it. Now we cut square holes into it, one every 750 nanometres. They take up 14 percent of the film.', 'Film from above; holes appear; 14 % is marked.'],
    ['And these holes are too narrow. Less than half a wave of the light fits into them, so the light cannot run through. It only fades with depth. Only a few percent should come out. But at one colour, 87 percent of all the light gets through. How?', 'Hole from the side, field fading; then the calculated 87 %.'] ] },
  { title: 'Waves on silver', beats: [
    ['Silver can carry light along its surface. The light holds on to the metal, and runs along it, like a wave on water.', 'Sketch: surface wave.'],
    ['Light from above cannot start such a wave on a smooth film. But every hole starts a small one. And when the holes are about one wave apart, all the small waves are in step. They add up.', 'Sketch: small waves from the holes, out of step and in step.'],
    ['This is the calculated field. At the edges of the holes, it is more than ten times as strong as in the light that arrives. So much light has collected there that even a small part of it is a lot.', 'Solved strength of the field at 816 nm.'] ] },
  { title: 'Two sides, two colours', beats: [
    ['The film also has a lower side. What comes through the holes starts a wave there too, and that wave sends light on, downwards.', 'Solved field in motion with the wave below.'],
    ['So there are two waves, and they feel each other through the holes. Think of two pendulums, joined by a weak spring. They can swing together, or against each other. And when they swing against each other, they are a little faster.', 'Two pendulums with a spring.'],
    ['For light, a faster swing means a shorter wave, so another colour. That is why two colours pass. At 816 nanometres, the two sides swing together. At 790, they swing against each other.', 'Two solved fields side by side and the solved curve with two peaks.'] ] },
  { title: 'Change the film', beats: [
    ['Now we make the film thicker. The two sides feel each other less, and the two colours come closer to each other. At 500 nanometres only one is left. Make the film even thicker, and less and less light gets through.', 'Solved curves for 320 to 600 nm.'],
    ['And what sets the colour? Mostly the distance of the holes. Put them closer together, and both colours move to shorter waves. Farther apart, and they move to longer ones.', 'Solved curves for 700, 750 and 800 nm.'] ] },
  { title: 'Is it right?', beats: [
    ['Luis Martín-Moreno and colleagues explained this in 2001. In their calculation, the two colours are at 782 and 788 nanometres. Ours are at 790 and 816. Why are they not the same?', 'Printed and calculated peaks on one axis.'],
    ['They used a simple rule for the surface of the silver. We also calculated the field inside the metal. It reaches about 23 nanometres deep. So for the light, each hole is a little wider than it looks. And indeed, with holes of 240 nanometres instead of 280, our two colours are almost where theirs are.', 'Hole with the soft edge; the peaks of the 240 nm holes move to the printed ones.'],
    ['In the experiment, only one broad peak was seen, near 800 nanometres. Less than 14 percent got through. That is still much more than the few percent we expected. The authors say that small differences between the holes can explain the rest. Every size of hole has its own colours.', 'Measured value; curves of three hole sizes.'],
    ['So the light does not squeeze through one hole. The whole pattern collects it on the surface, and passes it on to the other side.', 'Solved field in motion over several holes.', { hold: 0.7 }] ] } ] },
{ id: 'cooling-mirror', title: 'A mirror that cools itself', question: 'Colder than the air, in full sunlight', chapters: [
  { title: 'Cold in the sun', beats: [
    ['Put a black plate in full sunlight, and it gets hot. In 2014, a group at Stanford put a mirror on a roof, right in the sun. It did not warm up. It got colder than the air around it, by almost 5 degrees.', 'Plate and mirror under the sun with two thermometers.'],
    ['It has no plug, and no moving parts. But heat cannot just disappear. So where does it go? It goes up, through the air, and out into space.', 'Heat waves rise from the mirror past the air.'] ] },
  { title: 'A window in the sky', beats: [
    ['Everything warm sends out light. We cannot see it, because its waves are too long. Most of them are around 10 micrometres, about twenty times longer than the waves of green light.', 'Green wave and heat wave to scale, then the curve of heat at 18 °C.'],
    ['The air does the same. It sends heat down to us, and for most of these waves it is like a wall. But the wall has a window. Between 8 and 13 micrometres, dry air is clear. Here heat can get out, and very little comes back.', 'The transmission of the winter sky over the curve.'] ] },
  { title: 'Two jobs at once', beats: [
    ['At night, this is enough. A black plate loses 100 watts per square metre to the sky, and gets colder than the air. But by day, the sun brings 865 watts. The sun wins easily.', 'Bars: 101 W out, 865 W in.'],
    ['So the mirror must do two opposite things. For sunlight it must be bright, and send everything back. For heat it must be dark. That sounds wrong, but there is a law: a surface that takes in a wave well also sends it out well.', 'One axis with sunlight and heat; the ideal surface.'] ] },
  { title: 'Seven thin layers', beats: [
    ['At the bottom is silver. It reflects almost 98 percent of the sunlight. But it reflects the long waves of heat as well. So silver alone sends out almost no heat.', 'Silver; solved curves for sunlight and heat.'],
    ['On top of it lie clear layers of silica, which is glass, and of hafnia. Sunlight passes through them. But the long waves of heat shake the atoms in the glass, and are taken in. So now the mirror can also send out heat, and it does so mostly in the window.', 'Layers appear; solved emissivity rises in the window.'],
    ['Four of the seven layers are very thin. Their echoes join the light from the silver, and a little more sunlight goes back. But above all, they help to send out more heat. Without them, the mirror would cool with 23 watts per square metre. With them, it is 32.', 'The four thin layers enlarged; two bars.'] ] },
  { title: 'The balance', beats: [
    ['Now we add it all up, for one square metre, as warm as the air. The mirror sends out 137 watts. The sky sends back 82. And a good 22 come from the sunlight that was not reflected. So 32 and a half watts are left for cooling.', 'Balance with bars.'],
    ['So the mirror gets colder. But a colder mirror sends out less, and the air around it brings heat back. In our calculation, the two are equal at 3.7 degrees below the air. There it stops.', 'Two solved lines that cross.'],
    ['The real mirror did even better: 4.9 degrees, and 40 watts. Its layers sent out more heat than ours. We do not have the exact data of its glass, so we used tables of other films. When we put in the heat that was measured, our sum gives 4.3 degrees, and almost 39 watts.', 'Measured and calculated values; the two emissivity curves.'],
    ['So this is the whole trick. Send the sunlight back, and let the heat out through the window, into the cold of space.', 'Mirror under the sky.', { hold: 0.7 }] ] } ] },
{ id: 'woodpile', title: 'A crystal that blocks light', question: 'Clear rods, and no way through', chapters: [
  { title: 'A pile of rods', beats: [
    ['These are rods of silicon, stacked crosswise, like logs in a pile. Each rod is just over one micrometre wide, far thinner than a hair. And almost three quarters of the pile is only air.', 'The pile grows layer by layer.'],
    ['Our eyes cannot see through silicon. But infrared light, the kind that warm things send out, goes right through it. So this pile should be clear for infrared. And yet, with eight layers, only about 1 percent gets through. What stops the light?', 'Infrared light passes one rod, and not the pile.'] ] },
  { title: 'Echoes in step', beats: [
    ['Every layer of rods sends a little of the light back. One echo alone is weak. If the echoes come back out of step, they cancel each other, and the light goes on almost as if nothing had happened.', 'Sketch: echoes of the layers, out of step.'],
    ['But one wavelength fits. Down to the next echo and back again is then exactly one wave longer. So all the echoes are in step, and they add up. The light goes back, step by step, and very little is left to go on.', 'Sketch: the wave gets longer until the echoes are in step.'],
    ['This is the calculated field, for a wavelength of 11 and a half micrometres. The light comes from above. With every layer it gets weaker, and below the pile it is almost dark.', 'Solved field in eight layers.'] ] },
  { title: 'Every layer counts', beats: [
    ['Now we count the layers, at 11 micrometres. Two layers let 84 percent through. Three, 42. Four, 27. Five, only 9. And with eight layers, about 1 percent is left.', 'Bars of the calculated transmission.'],
    ['And this happens not only at one wavelength. From 10 to almost 15 micrometres, there is a wide, dark gap. Longer waves pass. They are too long to notice the single rods.', 'Solved spectra for two to eight layers.'] ] },
  { title: 'From every side', beats: [
    ['A stack of flat layers can do this too. But it has a weak point: light that runs along the layers meets no echo at all. That is why these rods are crossed. The pattern repeats in all three directions, so there are echoes on every side.', 'Sketch: flat layers and crossed rods.'],
    ['There is one more trick. The third layer runs like the first one, but it is shifted by half a step. So its rods lie above the gaps of the first. Without this shift, eight layers let more than four times as much light through.', 'The rods slide; solved values with and without the shift.'],
    ['And when we tilt the light by 60 degrees, the edge of the gap moves a little. But the gap stays.', 'Solved spectra for 0, 30 and 60 degrees.'] ] },
  { title: 'Is it right?', beats: [
    ['Shawn-Yu Lin and colleagues built this crystal in 1998, with the machines that make computer chips. Through five layers, they measured about 8 percent. We calculate 9. And for eight layers, they expected about 1 percent. So do we.', 'Measured and calculated values.'],
    ['It does not fit everywhere. With two layers, they measured about 70 percent, and we get 84. Our rods are perfect, and our light comes from exactly one direction. Theirs were real.', 'Measured and calculated values for two to five layers.'],
    ['So no part of this crystal is a mirror. Every rod is clear. It is only their order that turns the light back.', 'The pile with light that turns back.', { hold: 0.7 }] ] } ] },
{ id: 'guided-resonance', title: 'How long a film holds light', question: 'Silicon, some holes, and a trap for light', chapters: [
  { title: 'Light that waits', beats: [
    ['This is a thin film of silicon, with round holes in a square pattern. Most light needs only an instant to cross it. It goes in, bounces a little, and leaves.', 'Film with holes in 3D view; light crosses it.'],
    ['But a few exact colours stay. They swing inside the film, and leak out bit by bit. How long do they stay? That is something we can choose, with the size of the holes.', 'Solved field away from the line, then on it.'] ] },
  { title: 'Two sharp lines', beats: [
    ['Here is the light that gets through, colour by colour, when it comes in at a slant. The slow wave is easy. The film has two surfaces, and their echoes help or weaken each other. A plain film does that too.', 'Solved spectrum grows; the plain film is laid under it.'],
    ['But then there are two sharp lines. At these two colours, part of the light has waited in the film, and comes out late.', 'Zoom on the lines.'],
    ['In 2002, Shanhui Fan and John Joannopoulos said: this is all there is. Some light goes straight through. Some light waits. Add the two, and you get the whole curve.', 'Two paths that add up.'],
    ['Their formula needs a plain film, the place of the line, and its width. The shape is not free. It has to follow, because no light may get lost. And here is our full calculation, point by point. It lies right on the curve.', 'The curve of the formula, then the solved points.'] ] },
  { title: 'The size of the door', beats: [
    ['Now to the holes. They are the door of the trap. Without them, the light inside could never get out. With them, it leaks.', 'Film from the side; the holes open.'],
    ['With holes of 240 nanometres, the light swings about 32 times, until a third of it is left. Now we make them half as wide. And it swings 260 times.', 'Two decaying swings, calculated.'],
    ['The longer the light stays, the sharper its colour. So the line of the small holes is eight times narrower. A lamp needs a short stay. A laser needs a long one.', 'The two solved lines on one scale.'] ] },
  { title: 'The hidden line', beats: [
    ['One line hides. When light comes straight from above, there is nothing to see at this colour. But tilt the light by only 3 degrees, and there it is, very sharp.', 'Two solved spectra around the hidden line.'],
    ['Look at the light inside. Left and right of each hole, it swings in opposite directions. So what leaks out on the left cancels what leaks out on the right. Straight up, nothing gets out. And nothing gets in.', 'Solved field; the two leaks cancel.'],
    ['With a little tilt, the two do not cancel completely any more. The smaller the tilt, the smaller the leak. Half the tilt, and the light stays four times as long.', 'Solved qualities against the tilt.'] ] },
  { title: 'Is it right?', beats: [
    ['Fan and Joannopoulos followed the light in time, and watched it fade. We calculate each colour by itself. Still, each of our lines is less than 1 percent away from theirs. And the light stays almost equally long.', 'Printed and calculated values.'],
    ['Only the smallest holes do not fit. With 60 nanometres, they found about 800 swings, and we find 2700. Such a tiny hole, and such a long stay, are hard to calculate. We do not know where the difference comes from.', 'The two values.'],
    ['So a film can be a window, or a trap. It is the same silicon. The holes decide.', 'Film with light inside.', { hold: 0.7 }] ] } ] },
{ id: 'butterfly-wing', title: 'The blue of a butterfly', question: 'A blue wing without blue dye', chapters: [
  { title: 'Blue without dye', beats: [
    ['This is a Morpho butterfly. Its wing shines bright blue, but there is no blue dye in it. The blue comes from a shape that is too small to see.', 'Butterfly, drawn; the wing shines.'],
    ['The wing is covered with scales, and on each scale stand thin walls. Every wall carries 16 small shelves, one to the left, one to the right, and so on. One shelf is only 62 nanometres thick. A hair is about a thousand times thicker.', 'Zoom from the wing to one wall; shelves appear.'] ] },
  { title: 'Echoes in step', beats: [
    ['One shelf alone sends back very little light. So look at two shelves on the same side. The light that goes to the lower one has a longer way, down and up again.', 'Two shelves with two rays.'],
    ['For light, this extra way is as long as 483 nanometres of air. That is one whole wave of blue. So the blue echoes swing together, and add up. The echoes of red light do not.', 'Two waves leave: blue in step, red not.'],
    ['Now we count. With 2 shelves on the wall, 13 percent of this blue comes back. With 4 shelves, 32 percent. With 8, it is 54. And with all 16, it is 61.', 'Shelves are added; calculated curve.'] ] },
  { title: 'Blue from many sides', beats: [
    ['A mirror shines in one direction only. But this wing is blue from many sides. The reason is a small shift. The shelves on the right sit half a step lower than the shelves on the left.', 'One wall; the shift is marked.'],
    ['Straight back, the echo from the left swings up while the echo from the right swings down. They cancel. But to the side, one of the two has a longer way. There, they swing together.', 'Two waves straight back, then to the side.'],
    ['We can test this. Put all shelves at the same height, and 60 percent goes straight back. With the real shift, it is only 6. And 50 percent goes out to the left and to the right.', 'Calculated light above both walls.'] ] },
  { title: 'A drop of alcohol', beats: [
    ['Now fill the gaps with alcohol. Blue dye would stay blue. But to light, the shelves and the alcohol are almost alike. So every echo gets weaker.', 'Gaps fill with alcohol.'],
    ['Light is also slower in alcohol, so the step counts as longer. The blue goes out. What is left is a weaker peak, and it is green.', 'Calculated curves, dry and wet.'] ] },
  { title: 'Is it right?', beats: [
    ['Boris Gralak, Gérard Tayeb and Stefan Enoch calculated this wing in 2001. For light that swings along the walls, their peak is 58 percent, at 478 nanometres. Ours is 58 percent, at 477.', 'Paper and calculation.'],
    ['A real wing is less tidy. Its walls are pointed at the top, for example. With seven shorter shelves at the top, only 14 percent of this blue comes back. So our 58 percent is for a perfect wall. And real walls differ in height. This spreads the two directions into a wide glow. We leave it out.', 'Wall with a pointed top; its curve.'],
    ['So this blue is not in the material. It is in the distances. Change them, and the colour changes too.', 'Wall and blue light.', { hold: 0.7 }] ] } ] },
{ id: 'germanium-coating', title: 'Colour from a very thin film', question: 'Fifteen nanometres that turn gold blue', chapters: [
  { title: 'Too thin for a colour', beats: [
    ['This is gold. Now we put germanium on it, a film of only a few nanometres. And the gold changes its colour. Every added nanometre gives a new one.', 'Gold patch; its calculated colour changes with the thickness.'],
    ['A soap film shows colours too. But it needs about a hundred nanometres for that. This film has 15. It should be too thin for a colour. So how does it work?', 'Both films drawn to one scale.'] ] },
  { title: 'The missing delay', beats: [
    ['A film has two surfaces, so there are two echoes. When one swings up while the other swings down, they weaken each other. For this, the second echo must come half a wave late.', 'Film with two echoes; two waves.'],
    ['In a clear film, all of this delay comes from the way, down and back. For red light in germanium, this takes 36 nanometres. But our film has only 15. So more than half of the delay is missing.', 'Bar of the delay.'],
    ['The rest comes from the surfaces. A clear surface sends its echo back exactly in step, or exactly against it. But germanium and gold also swallow light. Such a surface can give its echo any delay in between.', 'Two arrows for the echoes; the bar fills.'] ] },
  { title: 'Light that stays', beats: [
    ['So for one colour, the two echoes weaken each other. For this film, it is red. Red is missing in the light that comes back, and that is why the gold looks blue.', 'Calculated curves of gold and film; colour patch.'],
    ['And where is the red light now? 14 percent of it comes back. 4 percent is lost in the gold. And 82 percent stays in the germanium, in a film that is 45 times thinner than the wave. There, it turns into heat.', 'Calculated shares.'],
    ['Without the swallowing, this would not work. If the germanium were clear, 70 percent would come back.', 'Calculated curve of clear germanium.'] ] },
  { title: 'One nanometre more', beats: [
    ['Now change the thickness. With 7 nanometres, green is the darkest colour. With 15, it is red. With 20, it is already past what we can see. Every added nanometre moves the dark colour by about 19 nanometres. And one nanometre is only a few layers of atoms.', 'Calculated curve moves with the thickness.'],
    ['Tilt a soap film, and its colour changes. But germanium bends the light steeply down. So the way inside stays almost the same. Even at 40 degrees, the same colour is dark.', 'Tilted ray; calculated curves.'] ] },
  { title: 'Is it right?', beats: [
    ['Mikhail Kats and three colleagues made these films, and measured them, in 2013. Here are their darkest colours, and here are ours. On average, one nanometre does the same in both. But ours lie 20 to 46 nanometres too far to the red.', 'Measured and calculated points.'],
    ['We use the numbers that they measured for the two materials. But even their gold without a film sends back less light than these numbers say. So the real layers were a little different from ours.', 'Gold: measured and from its numbers.'],
    ['So a film does not need room for a wave. If its materials swallow light, the surfaces bring the missing delay.', 'Film and its colours.', { hold: 0.7 }] ] } ] },
{ id: 'perfect-absorber', title: 'Gold that swallows light', question: 'More gold, and less light comes back', chapters: [
  { title: 'A mirror goes dark', beats: [
    ['Gold is a very good mirror for infrared light. 98 percent comes back. Now we add even more gold, small discs just above the mirror. And at one colour, almost nothing comes back.', 'Gold mirror, then discs; rays.'],
    ['Each disc is 320 nanometres wide, but only 20 thick. It lies on a clear film of 30 nanometres. Below that is the mirror, and no light gets through it. So where does the light go?', 'Side view with sizes.'] ] },
  { title: 'A trap under the disc', beats: [
    ['Light pushes the electrons in the disc from one edge to the other. In the mirror below, electrons run the opposite way. Together, this makes a loop of current.', 'Side view, electrons in motion.'],
    ['Inside this loop, the light is caught. Here it is, calculated, in the thin gap between disc and mirror. But this works only for one colour. At another colour, the gap stays almost empty.', 'Solved field on and off the dark colour.'],
    ['Half a wave has to fit under the disc. The thin gap slows the light, so this wave is much shorter than in air. A wider disc catches a longer wave. With 280 nanometres, the darkest colour is at 1353. With 320, it is at 1503. And with 340, near 1580.', 'Solved curves for three widths.'] ] },
  { title: 'Two equal echoes', beats: [
    ['The caught light leaks out again. On its way, it meets the light that the mirror sends straight back. One swings up while the other swings down. If both are equally strong, nothing is left.', 'Two waves and their sum.'],
    ['When are they equally strong? The trap must turn as much light into heat as it leaks out. Too much leak, and the light from the trap is too strong. Too little, and it is too weak.', 'Balance of heat and leak.'],
    ['The gap sets this balance. With 20 nanometres, too little leaks out, and 6 percent is left. With 40, too much leaks out, and 5 percent is left. With 30, it fits. Then only 0.2 percent is left.', 'Solved values against the gap.'] ] },
  { title: 'From every direction', beats: [
    ['Many dark coatings are made of clear layers, and they change their colour when you tilt them. But here, each disc has its own trap. And the trap does not care where the light comes from.', 'Tilted light on layers and on discs.'],
    ['At 20 degrees, 1 percent is left. At 40 degrees, it is still only 1 to 4 percent.', 'Solved values against the angle.'] ] },
  { title: 'Is it right?', beats: [
    ['Andreas Tittl and colleagues built such a surface in 2014. Their darkest colour is at 1480 nanometres, with about 2 percent left. Ours is at 1503, with only 0.2 percent left.', 'Paper and calculation.'],
    ['We calculated this in two ways, and round metal edges are hard for both. The first way cuts space into small pieces. With finer pieces, the dark colour settles at one place. The second way builds the light from waves. There, the dark colour jumps between 1454 and 1521. So we trust the first.', 'Places of both methods on one line.'],
    ['So a mirror can turn dark without any black paint. It only needs a second echo, just as strong as the first. The light ends as heat in the gold.', 'Discs and mirror.', { hold: 0.7 }] ] } ] },
{ id: 'micropillar-cavity', title: 'A pillar that holds light', question: 'A small room that makes a lamp faster', chapters: [
  { title: 'A slow lamp', beats: [
    ['Inside this block sits a tiny crystal. Give it energy, and it sends out one single piece of light, a photon. But it takes its time. And the photon can go in any direction.', 'Crystal in a block; photons leave to all sides.'],
    ['Can we make it faster, and tell the light where to go? In 1998, Jean-Michel Gérard and colleagues put such crystals into pillars, about one thousandth of a millimetre wide.', 'The pillar grows around the crystal.'] ] },
  { title: 'A room for light', beats: [
    ['The pillar is a stack of two materials, layer on layer. Each layer is a quarter of a wave thick. Then all the echoes add up, and the stack is a mirror.', 'Layers with echoes.'],
    ['One layer in the middle is thicker, one whole wave. There is a mirror above it, and a mirror below it. So the light stays in between. Here it is, calculated.', 'Solved light in the pillar.'],
    ['The light cannot leave to the side either. The pillar guides it, like a glass fibre. And because the upper mirror has fewer layers, most of the light leaves at the top.', 'Side walls; light leaves at the top.'] ] },
  { title: 'Long stay, small room', beats: [
    ['Two numbers say how good this room is. The first is how long the light stays. In our pillar, it swings about 800 times, until a third of it is left.', 'Calculated decay.'],
    ['The second is how small the room is. In a small room, the light of one photon is packed more tightly. So it pulls harder at the crystal.', 'Large and small room.'],
    ['Edward Purcell put the two together in 1946. The longer the stay, and the smaller the room, the faster a crystal gives its light.', 'Stay divided by room.'] ] },
  { title: 'The rough wall', beats: [
    ['But the real pillar held its light for only about 320 swings, not 800. The thesis from this group names the reason. The pillar was cut out of a block, and its wall is rough. There, light is scattered out.', 'Calculated and measured stay; rough wall.'],
    ['In a narrow pillar, this gets worse, because more of the light runs along the wall. With thinner upper mirrors, the wide pillar held light for 130 swings. The narrow one managed only 70.', 'Solved light across two pillars.'],
    ['So a smaller room helps less than it should. This one is less than half as large. But the light also leaves almost twice as early. So a crystal in it gets 7 times faster, and not 12.', 'Trade between room and stay.'] ] },
  { title: 'Is it right?', beats: [
    ['With the measured stay, our pillar should make a crystal 26 times faster. The printed number is 32. Most of the difference is the room. Theirs has a size of 5, and ours has 5.8.', 'Printed and calculated.'],
    ['The thesis does not print how thick the layers are. We chose them, so that one pillar has the measured colour.', 'Line of one pillar.'],
    ['Both speeds are for a crystal in exactly the right place, with exactly the right colour. In the real pillars, the crystals became 3 to 5 times faster.', 'Ideal and real crystal.'],
    ['The crystal alone does not decide how fast its light comes. The room around it decides too.', 'Pillar with light.', { hold: 0.7 }] ] } ] },
{ id: 'capacitor', title: 'A capacitor is switched on', question: 'How the field gets between the plates', credit: 'Turn this field yourself on the page of this lecture', chapters: [
  { title: 'The switch', beats: [
    ['This is a capacitor: two round metal plates, one millimetre apart, in a loop of wire. The yellow box is a battery with a switch.', 'The loop in space; the camera goes around it.'],
    ['Everybody learns what happens when the switch closes. Charge builds up on the plates, and a field builds up between them. But how does the field get there?', 'Close to the plates.'],
    ['We solved Maxwell’s equations for this loop, in space and in time. Here is its first billionth of a second.', 'Back to the whole loop.'] ] },
  { title: 'The field sets out', beats: [
    ['The switch closes. Colour shows how strong the electric field is, and the small arrows show where it points. It starts at the battery, and its front runs at the speed of light.', 'Solved electric field on a cut, first moments.'],
    ['The wire guides it. But the field also takes the short way, straight through the air. So it touches the plates before the current has come around the wire.', 'The front reaches the plates.'],
    ['The light in the wire shows the current: the brighter, the stronger. Now it has arrived, and the plates begin to fill.', 'Current reaches the plates.'] ] },
  { title: 'Between the plates', beats: [
    ['Now take the upper plate away, and look into the gap from above. The field comes in from the side of the battery.', 'Cut through the middle of the gap, seen from above.'],
    ['It runs across, gathers at the far edge, and comes back. For a moment, the voltage at the edge is higher than in the middle.', 'The wave crosses the gap and comes back.'],
    ['After half a nanosecond, these waves are small against the field, and the field keeps growing. This is the even field that we know from the textbook.', 'The field becomes even.'] ] },
  { title: 'The magnetic field', beats: [
    ['Every current has a magnetic field around it. Here it is, in blue, all along the loop.', 'Solved magnetic field on the same cut.'],
    ['It also reaches between the plates, where no charge crosses. But most of that comes from the wire, which stands on one side. So here are the same plates on straight wires, charged slowly. Now all sides are alike. And still, there is a magnetic field in the gap.', 'Close to the gap, then the same plates on straight wires, seen from above.'],
    ['This was the idea of James Clerk Maxwell. An electric field that changes acts like a current. In 1985, two physicists measured it inside a capacitor that charged slowly.', 'Textbook picture beside the solved field.'] ] },
  { title: 'Too much, and back again', beats: [
    ['The battery has one volt. But the plates do not stop at one. They climb to 1.54 volts.', 'Voltage curve beside the field.'],
    ['The current cannot stop at once, because its magnetic field keeps it going. So the charge swings to and fro. One swing takes 2.8 nanoseconds.', 'The curve swings, the current turns around.'],
    ['With a larger resistor, this swing is gone. The voltage creeps up to one volt, and stays there.', 'Second curve.'] ] },
  { title: 'How it is calculated', beats: [
    ['How is this calculated? We cut the space into 2.8 million small cells, very thin ones between the plates. Each cell keeps its electric and its magnetic field.', 'The lines of the real grid around the loop.'],
    ['Then time moves on in tiny steps. In every step, each field changes the other one next to it. The method is called FDTD. After thirty-one thousand steps, six nanoseconds are over.', 'A small calculation along one line, step by step.'] ] },
  { title: 'Is it right?', beats: [
    ['The textbook formula for such a circuit also gives a peak of 1.54 volts. It knows nothing of the waves, but it gets the slow part right.', 'Formula on the calculated curve.'],
    ['We also gave our solver six other problems, and solved them with exact formulas or separate programs. All six answers agree within one percent.', 'Six bars against the limit.'],
    ['Two things are missing. Nobody has measured these first waves in this loop. And our metal is perfect, while real copper would slow the charge a little.', 'List of limits beside the loop.'],
    ['So a capacitor does not just fill up. First, a wave arrives. Then it runs to and fro. And only then comes the calm.', 'The whole loop with its field.', { hold: 0.7 }] ] } ] },
{ id: 'spinning-magnet', title: 'A spinning magnet', question: 'How copper is pushed without a touch', credit: 'Turn this wheel yourself on the page of this lecture', chapters: [
  { title: 'The wheel', beats: [
    ['Eight magnets sit on a wheel. Red marks the north poles, and blue the south poles. One centimetre below lies a plate of copper.', 'The wheel at rest; the camera comes closer.'],
    ['Copper is not magnetic. A magnet at rest does nothing to it. But when the wheel turns, the plate is pushed down and dragged along, and nothing touches it. So what pushes it?', 'The wheel begins to turn, with the arrow of the force.'],
    ['We solved the equations of the field and the currents, in space and in time. One turn takes a tenth of a second. Here it is in slow motion.', 'The whole scene with its currents.'] ] },
  { title: 'The field', beats: [
    ['Colour shows how strong the magnetic field is, and the small arrows show where it points. It is strong outside the wheel and weak inside, because the north poles point out, sideways, in, and sideways again, all the way around.', 'Cut through the wheel and the plate.'],
    ['As the wheel turns, every pole brings its field down to the copper, and takes it away again. And a field that changes drives currents in metal.', 'Close to the plate.'] ] },
  { title: 'The currents', beats: [
    ['Now look at the plate from above. The light is the current, and its streaks run the way the current runs. It flows in rings, and the rings travel along with the poles.', 'Current in the plate from above.'],
    ['Each ring is a magnet too, and it works against the change. In front of a coming pole, it pushes back. Behind a leaving pole, it pulls. So the wheel drags the plate along.', 'Sketch of a pole and two rings beside the solved current.'] ] },
  { title: 'Two pushes', beats: [
    ['The yellow arrow is the force on the whole plate. On average, it pushes down with almost six newtons, and along with five. Together, that is about the weight of 800 grams.', 'Force as an arrow, with its curves.'],
    ['What if the wheel turns faster? At first, both pushes grow. But at about 15 turns per second, the drag has its peak, and then it falls.', 'Push against speed.'],
    ['The rings need time to fade. When the poles come faster than that, each ring stays right below its pole, like a mirror image. Then it pushes straight away, and hardly along.', 'Sketch of poles and rings, slow and fast.'] ] },
  { title: 'A ball that turns back', beats: [
    ['Now a ball of aluminium, beside a single magnet. The magnet turns one way, and the ball is turned the other way. That is because beside a magnet, its field turns backwards.', 'Ball and magnet from above, with the arrow of the torque.'] ] },
  { title: 'How it is calculated', beats: [
    ['How is this calculated? The field of a magnet is known as a formula. So we cut only the metal and the air around it into cells, 130 thousand of them.', 'The lines of the real grid.'],
    ['The field soaks slowly into the metal, almost like heat. So in each step of time, one large set of equations is solved for all cells at once. 512 steps make two turns.', 'The first turn, step by step.'] ] },
  { title: 'Is it right?', beats: [
    ['For a ball beside a small magnet, there is an exact solution. Our solver comes within one percent of it. For the plate, a second method agrees.', 'Bars of the differences against their limits.'],
    ['In 2025, four researchers measured force and torque on such a ball. Here are 100 of their values. On average, they are 10 percent below ours. One is 27 percent below, and that is more than the limit we had set. We do not know why.', 'The measured points against the exact solution.'],
    ['The wheel itself has not been measured, as far as we know. And our plate is held still. A free plate would start to move.', 'List of limits beside the wheel.'],
    ['So copper does not need to be magnetic to feel a magnet. It is enough that the magnet moves. The field drives currents, and the currents push back.', 'The whole scene, turning.', { hold: 0.7 }] ] } ] },
{ id: 'heat-wave', title: 'A room in a heat wave', question: 'Why one room stays cool and the other does not', credit: 'Change these rooms yourself on the page of this lecture', chapters: [
  { title: 'Two rooms', beats: [
    ['Here are two rooms on the same hot day. They have the same window, the same concrete, and the same fresh air at night. Only one thing differs. The left room has a soft ceiling below its concrete.', 'Both rooms cut open, from the early morning on.'],
    ['Every day is like this one, and nobody cools the rooms. In the evening, the left room reaches 30 degrees. The right one stays below 27. Why?', 'The day goes on until the hottest hour.'],
    ['We calculated how heat moves through the air, the walls and the windows. The film is much faster than life: a whole day takes about half a minute.', 'Evening and night in both rooms.'] ] },
  { title: 'What the colours show', beats: [
    ['Colour shows the temperature. The air, the inner side of every wall, and the layers in the cut walls are all calculated. Concrete has a white outline.', 'Close to the left room, with names.'],
    ['After noon, the sun comes around to the window. The blind keeps most of it out. But some light gets in, and people and lamps add their heat.', 'Both rooms in the afternoon, with the sun.'] ] },
  { title: 'Concrete takes in heat', beats: [
    ['Look at the ceilings. On the right, the concrete touches the room. During the day it takes in 3.5 kilowatt hours, and still it warms by less than three degrees.', 'Close to both ceilings, with the heat in them as a curve.'],
    ['On the left, the same concrete lies behind a soft board and insulation. Almost no heat gets there. So the heat stays in the room, and the room gets hot.', 'The same picture until the evening.'] ] },
  { title: 'The night', beats: [
    ['At six in the evening, the windows open. Cool air comes in, ten times the volume of the room every hour. It carries the heat of the concrete away.', 'The windows open; air comes in.'],
    ['What if a window stays shut? Then the concrete gets warmer day after day, until it helps much less. This is the same room as the right one, and now it reaches almost 34 degrees.', 'Left: the same room, always shut.'],
    ['So a cool room needs two things. It needs concrete that takes in heat during the day, and cool air that takes it out again at night.', 'The three days as curves.'] ] },
  { title: 'How it is calculated', beats: [
    ['How is this calculated? We cut every wall into thin slices, 113 points in all for the right room. Heat moves from slice to slice, in steps of ten minutes.', 'The real points in the ceiling, and their temperature.'],
    ['The walls, the floor and the ceiling also send heat to each other as radiation. And we look for the day that ends just as it began, because then it repeats.', 'Sketch of the radiation, then the day as a closed curve.'] ] },
  { title: 'Is it right?', beats: [
    ['An international standard describes eighteen rooms like these. We compared three temperatures in each room. 52 of 54 are within half a degree of the published ones.', 'All differences as dots.'],
    ['The other two belong to one room. There, our hottest hour is 1.4 degrees too warm, and we do not know why.', 'The two dots of room A1b.'],
    ['Some things are missing. In our rooms, all the air is equally warm, but real air is warmer under the ceiling. And how much air a real window lets in depends on the wind.', 'List of limits beside the rooms.'],
    ['So concrete alone does not keep a room cool. It stores the heat of the day, and gives it to the night. But the heat must be able to reach it, and the night air must be able to take it away.', 'Both rooms, turning.', { hold: 0.7 }] ] } ] },
{ id: 'coil-crack', title: 'A coil finds a crack', question: 'How a coil feels a slot in metal', credit: 'Scan this slot yourself on the page of this lecture', chapters: [
  { title: 'The coil', beats: [
    ['This is a plate of aluminium with a thin slot in it. The slot is 12.6 millimetres long and 5 deep, but it is less than a third of a millimetre wide.', 'The plate from close, with the slot named.'],
    ['It stands for a crack, as in the wing of an aircraft. A coil of wire glides over it, and never touches the metal. How can it find the slot?', 'The coil comes in and glides over the slot.'],
    ['We solved the equations of the field and the currents, for 89 places of the coil. The curve is its signal. It is drawn while the coil moves.', 'The whole scan with its currents and the curve.'] ] },
  { title: 'Currents in the metal', beats: [
    ['Now look at the metal from above. The current in the coil goes back and forth 900 times a second. Its field changes just as fast, and that drives currents in the metal. They run in circles below the coil.', 'The currents from above, the coil far from the slot.'],
    ['But no current can cross the slot, because it is filled with air. So the circles bend. The current goes around the ends of the slot, or below it.', 'The coil comes to the slot, and the streaks bend. Then the cut from the side.', { hold: 1.8 }] ] },
  { title: 'The signal', beats: [
    ['The currents in the metal have a field too, and it works against the field of the coil. An instrument sees that as a loss of inductance. The slot weakens the currents, so a part of that loss comes back. This is the signal.', 'Bars of the inductance, then the curve.'],
    ['It has two peaks. Right above the slot, only the calm middle of the circles meets it, and little changes. About 9 millimetres to the side, the strongest part of the circles would run right across it. There the signal is largest.', 'Coil and curve together, first in the middle, then at the peak.'] ] },
  { title: 'Back to the slot', beats: [
    ['An inspector has to go the other way, from the signal to the slot. So a program tried many lengths and depths, until the calculated signal fitted the measured one.', 'Curves of slots of different depth beside the measured dots.'],
    ['It found 12.3 by 5.0 millimetres. The real slot has 12.6 by 5. But a scan at 7000 hertz alone gives a depth that is 30 percent too large. There, most of the current stays in the top millimetre. Less of it goes below the slot, so the signal says less about the depth.', 'Found and real slot, then the thin layer of current.'] ] },
  { title: 'How it is calculated', beats: [
    ['How is this calculated? The field of the coil is known as a formula. So we cut only the metal and the air around it into cells, 216 thousand of them. They are smallest around the slot.', 'The lines of the real grid.'],
    ['For every place of the coil, one large set of equations is solved. We do it with the slot, and without it. The difference is the signal.', 'The scan, place by place.'] ] },
  { title: 'Is it right?', beats: [
    ['The signal of a real coil over such a slot has been measured. At 900 hertz, all 44 measured values are within 5 percent of ours. That was the limit we had set.', 'The measured dots on the calculated curve.'],
    ['At 7000 hertz, two of 30 are outside it, by less than half a percent. A second method gives the same. Perhaps the real coil differs a little from its printed size, but we do not know.', 'The distance of every dot from the calculation, with the limit.'],
    ['A real crack is harder. It is thinner and rougher than this slot, and nobody knows its width beforehand.', 'List of limits beside the scene.'],
    ['So the coil does not see the crack. It feels that the currents must go around it. And from that, we can work out how long and how deep it is.', 'The whole scene, turning.', { hold: 0.7 }] ] } ] },
];
