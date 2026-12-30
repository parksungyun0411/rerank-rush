import { ok, two, stuff, homonym, negation, bait, stale, offside, both, plain, shift, duo } from './build.js';

// Every query and page here is made up. No real person, company, brand or institution is meant.
// 영어 화면용 질의 묶음. 한국어 묶음의 번역이 아니라 같은 함정을 영어에 맞게 새로 쓴 것이다.

const first = [
  plain('egg', 'soft boiled egg minutes', ['soft', 'boiled', 'egg', 'minutes'], 'How many minutes for a soft yolk', [
    ok(3, 'Runny yolk at six and a half', 'Drop the egg in boiling water for 6.5 minutes, then cool it. The yolk still flows.', 14, 2),
    ok(2, 'Egg cross-sections by time', 'Photos from 4 to 12 minutes. You have to judge which one is soft.', 20, 2),
    ok(1, 'Peeling eggs without tears', 'An ice bath helps the shell come off. Nothing about timing.', 9, 1),
    ok(0, 'Soundproofing with egg cartons', 'I glued empty cartons to a wall. It did not help much.', 30, 1),
  ]),
  plain('laundry', 'laundry smells damp on rainy days', ['laundry', 'smell', 'damp', 'rain'], 'How to stop the damp smell when drying indoors', [
    ok(3, 'No more musty shirts', 'Vinegar rinse, space between hangers, a fan. In that order, with times.', 6, 2),
    ok(2, 'Why wet cloth goes sour', 'A long talk about bacteria. The fix is one line at the end.', 18, 1),
    ok(1, 'Picking a fabric softener scent', 'Eight scents compared. Nothing about slow drying.', 11, 2),
    ok(0, 'Street photos in the rain', 'How to frame neon lights on wet roads.', 8, 1),
    ok(0, 'I love the smell of rain', 'A short essay about wet soil and childhood.', 25, 0),
  ]),
  plain('catnight', 'why does my cat cry at night', ['cat', 'cry', 'night'], 'The reason a cat cries every night', [
    ok(3, 'Five reasons cats call after dark', 'Hunger, boredom, heat, age, pain. How to tell each one apart.', 10, 2),
    ok(2, 'Night crying in older cats', 'Covers cats over ten years old only.', 16, 1),
    ok(2, 'Fifteen minutes of play before bed', 'Helps if boredom is the cause. Other causes are not covered.', 5, 1),
    ok(1, 'How long do cats sleep', 'Average hours and when they wake up.', 22, 2),
    ok(1, 'A library of cat sounds', 'Twenty clips. No word on what they mean.', 13, 1),
    ok(0, 'Cat photo contest: night edition', 'Dates and prize money.', 2, 1),
  ]),
];

const stuffing = [
  plain('chili', 'chili too spicy fix', ['chili', 'spicy', 'fix'], 'How to rescue a pot that is too hot', [
    ok(3, 'You overdid the heat. Now what?', 'Add beans, a spoon of yogurt and a little sugar. Amounts included.', 7, 1),
    ok(2, 'Foods that calm the burn', 'Milk, cheese and sugar compared. No amounts for a whole pot.', 12, 2),
    ok(2, 'A mild recipe from scratch', 'Gentle from the start. Too late for a pot you already made.', 15, 1),
    ok(1, 'Sore stomach after hot food', 'What to do after eating it.', 9, 2),
    stuff('Chili spicy chili fix spicy chili', 'Spicy chili fix chili spicy links chili fix chili.', 1, 1),
    stuff('Too Spicy to Fix: naming our chili van', 'A vote on names for a food van.', 3, 0),
    stuff('Spicy chili speed eating table', 'Who ate the most spicy chili. The judges fix the clock at ten minutes.', 6, 1),
  ]),
  plain('window', 'stop window condensation', ['stop', 'window', 'condensation'], 'How to keep winter glass dry', [
    ok(3, 'Keeping winter glass dry', 'Air the room three times a day, halve the humidity, add film. Step by step.', 11, 2),
    ok(2, 'A quick tool for wiping wet glass', 'Wipes it fast. The water comes back.', 8, 1),
    ok(2, 'Five habits for a drier home', 'About the whole house. One line on glass.', 19, 2),
    ok(1, 'Leak or condensation?', 'Helps you tell which one made the wall wet. No cure.', 24, 1),
    stuff('Window condensation window stop', 'Window stop condensation window phone numbers window.', 2, 0),
    stuff('We bricked up a window', 'A building diary. Condensation was not why they had to stop.', 14, 1),
    stuff('Condensation, a poem', 'Tears on a window. The poet asks them never to stop.', 33, 0),
  ]),
  plain('chain', 'bike chain noise', ['bike', 'chain', 'noise'], 'How to silence a noisy chain', [
    ok(3, 'Clicking every time you pedal?', 'Oil the dry links, set the tension, check wear. In that order.', 13, 1),
    ok(3, 'Find the squeak by its place', 'Front, middle or back wheel. A picture for each repair.', 6, 2),
    ok(2, 'Cleaning and oiling routine', 'Regular care for the chain. It never says what causes a sound.', 21, 2),
    ok(1, 'A first repair kit', 'What to buy and what each tool does.', 17, 1),
    stuff('A day with a bike noise collector', 'She records chain noise, bells and wheels.', 4, 1),
    stuff('Bike chain bike noise chain bike', 'Chain noise bike chain parts chain results.', 1, 0),
    stuff('Sculpture: Bike Made of Chain', 'Old links welded together. It makes noise in the wind.', 28, 1),
  ]),
];

const staleness = [
  plain('library', 'city library loan limit', ['city', 'library', 'loan', 'limit'], 'How many books you can borrow right now', [
    ok(3, 'You can now borrow ten books', 'From this month every city library member can take ten at once.', 0, 1),
    ok(2, 'How many for children?', 'This year, for child cards only. Adults are not covered.', 4, 1),
    ok(2, 'Return dates and renewals', 'Two weeks, one renewal. The number of books hides under the table.', 3, 2),
    ok(1, 'Parking at the city library', 'Forty spaces below ground. No word on books.', 7, 1),
    stale(1, 'City library loan limit explained', 'Says five books. Popular, but written before the rule changed.', 74, 3),
    stale(0, 'Loan limit: common questions', 'Says three books. The rule has changed twice since.', 110, 2),
    stuff('Top hundred loans at the library', 'What the city borrowed most. No limit mentioned.', 2, 2),
  ], { fresh: true }),
  plain('nightbus', 'night bus timetable', ['night', 'bus', 'timetable'], 'When the night bus comes these days', [
    ok(3, 'After midnight: this month\'s times', 'Every stop from 12 to 4 a.m. Includes this month\'s changes.', 0, 1),
    ok(2, 'Three new night routes', 'Times for the three new routes only.', 2, 1),
    ok(2, 'Where is my bus right now', 'Shows the next one on a map. No full list of times.', 5, 2),
    ok(1, 'Night bus fares and transfers', 'Prices only.', 6, 1),
    stale(1, 'The complete night bus timetable', 'All routes on one page. Half of them no longer run.', 60, 3),
    stale(1, 'How to ride the night bus', 'Friendly, with photos. The times are from before the change.', 48, 3),
    stuff('Bus timetable design contest', 'Winning posters of a night bus timetable.', 3, 0),
  ], { fresh: true }),
  plain('label', 'recycle bottle label on or off', ['recycle', 'bottle', 'label'], 'Whether to peel the label under today\'s rules', [
    ok(3, 'Peel it off from now on', 'This year\'s rule. Take the label off and sort it with film.', 3, 1),
    ok(3, 'What changed in sorting this year', 'A new table for each item. Labels are at the top.', 5, 2),
    ok(2, 'Peeling labels the easy way', 'Warm water works. It does not say whether you must.', 40, 1),
    ok(1, 'Pick-up days for plastic film', 'A list by street. Nothing on labels.', 8, 1),
    stale(0, 'Recycle a bottle: label guide', 'Says leave the label on. Written before the rule changed.', 52, 3),
    stale(0, 'Confusing things to recycle', 'Nine hundred comments. It says the bottle label does not matter.', 66, 3),
    stuff('Bottle label printing quotes', 'Label design, label print, recycle mark on every bottle label.', 1, 0),
  ], { fresh: true }),
];

const homonyms = [
  plain('bat', 'how to choose a bat', ['choose', 'bat'], 'Choosing a bat for hitting a ball', [
    ok(3, 'Length and weight for your swing', 'Stand it by your leg and hold it out for a count of ten. Table by height.', 27, 2),
    ok(2, 'Wood or metal?', 'How each one hits. Nothing about size.', 12, 1),
    ok(2, 'Grip tape and handle width', 'Only about the handle.', 9, 1),
    offside(1, 'Where to choose a bat near you', 'Opening hours of sports shops. Nothing on size.', 15, 1),
    homonym('How bats choose a cave', 'A bat looks for warm, still air and a high ceiling.', 20, 2),
    homonym('Choose a bat box for the garden', 'Where the small flying guests like to sleep.', 5, 2),
    homonym('Choose your bat costume', 'Wings, ears and a cape for the party.', 2, 3),
  ]),
  plain('jam', 'how to clear a jam', ['clear', 'jam'], 'Clearing paper stuck in a printer', [
    ok(3, 'Paper stuck inside the printer', 'Power off, open the back, pull with both hands. Pictures for each step.', 11, 2),
    ok(3, 'Sheet caught in the rollers', 'How to clear it without tearing, and why it keeps happening.', 23, 1),
    ok(2, 'Which paper feeds best', 'Helps next time. It will not free a stuck sheet.', 10, 1),
    offside(1, 'What it costs to clear a jam', 'Repair prices by printer. No steps to follow.', 14, 1),
    homonym('Clear strawberry jam', 'Strain it twice for a jam you can see through.', 18, 2),
    homonym('Clear a traffic jam', 'How crews open a lane after a crash.', 4, 3),
    homonym('Jam session, clear sound', 'Placing microphones for a loud band.', 8, 0),
  ]),
  plain('crane', 'fold a crane', ['fold', 'crane'], 'Folding a paper crane', [
    ok(3, 'Paper bird in eighteen steps', 'Start from a square. A drawing for every fold.', 33, 2),
    ok(2, 'Folds every beginner needs', 'Valley, mountain, squash. The bird itself is not shown.', 17, 1),
    ok(2, 'A thousand birds on a string', 'How to hang them once they are made.', 16, 1),
    offside(1, 'Fold a crane: class times', 'Rooms and fees for an evening paper class.', 20, 1),
    homonym('Fold-away crane for small sites', 'Lifts two tons and folds into a truck.', 6, 1),
    homonym('How a crane folds its wings', 'Watching tall birds at the lake.', 10, 2),
    homonym('Crane driver licence', 'The fold in the form goes on the left.', 38, 1),
  ]),
];

const negations = [
  plain('tea', 'tea without caffeine', ['tea', 'without', 'caffeine'], 'Teas that contain no caffeine', [
    ok(3, 'Seven cups you can drink at midnight', 'Barley, chamomile, rooibos. Only leaves and grains with none.', 9, 2),
    ok(3, 'A shelf for poor sleepers', 'Every tea on it is caffeine free, with labels.', 12, 1),
    ok(2, 'Strong barley tea', 'One caffeine-free drink, made well.', 17, 2),
    ok(1, 'Measuring caffeine in ten teas', 'A table. The ones with zero are left out.', 21, 1),
    negation('Tea with the most caffeine', 'Ranked for staying awake. Weak ones without a kick are not listed.', 6, 2),
    negation('No tea is without caffeine, right?', 'Explains why green and black tea both have it.', 15, 2),
    negation('Not a day without caffeine', 'By someone who drinks five strong cups of tea.', 4, 1),
  ]),
  plain('nutless', 'cookies with no nuts', ['cookies', 'no nuts'], 'A cookie recipe that uses no nuts', [
    ok(3, 'Allergy-safe oat cookies', 'Oats and raisins instead. Also how to clean the counter.', 8, 1),
    ok(2, 'Basic butter dough', 'Flour, butter, sugar. Nuts are simply not mentioned.', 25, 2),
    ok(2, 'What to use instead of nuts', 'Seeds and other swaps. A list, not a recipe.', 13, 1),
    ok(1, 'Reading allergy labels', 'Where to look on the packet.', 10, 1),
    negation('Cookies with no nuts are boring', 'So this recipe doubles the walnuts and almonds.', 5, 2),
    negation('No gaps, all nuts', 'Cookies with nuts packed so tight you cannot see dough.', 3, 2),
    negation('Walnut cookies that do not burn', 'The right heat when there are nuts inside.', 11, 1),
  ]),
  plain('refund', 'when refunds are not allowed', ['refund', 'not allowed'], 'Cases where you cannot get money back', [
    ok(3, 'You will not get your money back if', 'Opened hygiene items, custom orders, expired tickets. One by one.', 6, 1),
    ok(2, 'Cancelling a custom order', 'Not refundable. Covers that one case only.', 14, 1),
    ok(2, 'Full refund policy', 'Forty clauses. The exceptions hide in number 31.', 9, 2),
    ok(1, 'How long a refund takes', 'Days until the money arrives.', 12, 2),
    negation('Every case where a refund is allowed', 'Only the good news. What is not allowed is not covered.', 7, 3),
    negation('How to ask for a refund', 'Steps for people who qualify, not for the others.', 5, 2),
    negation('Nothing is "not allowed" here', 'A shop that will refund anything.', 2, 1),
  ]),
  plain('plant', 'plants that do not need much water', ['plants', 'not', 'water'], 'Plants that live with little water', [
    ok(3, 'Once a month is enough', 'Cactus, snake plant, jade. A table of how often to water.', 19, 2),
    ok(3, 'Green desk for lazy people', 'Ten that survive being forgotten.', 7, 1),
    ok(2, 'Your first succulent', 'One kind only. Water every three weeks.', 16, 2),
    ok(1, 'Leaving plants with a neighbour', 'What to write on the note.', 11, 1),
    negation('Plants that need a lot of water', 'Do not miss a day or they droop.', 8, 2),
    negation('Do not believe "no water needed"', 'About ferns that must be sprayed daily.', 13, 1),
    negation('Not for forgetful people', 'Five thirsty plants that want water twice a day.', 4, 1),
  ]),
];

const baits = [
  plain('cold', 'get over a cold faster', ['get over', 'cold', 'faster'], 'What helps while you have a cold', [
    ok(3, 'What to do while you are ill', 'Sleep, drink, keep the air moist. See a doctor if the fever stays.', 12, 1),
    ok(2, 'Room humidity for a sore throat', 'One symptom only.', 9, 1),
    ok(2, 'Cold or flu?', 'A table of symptoms. A short note on care at the end.', 15, 2),
    ok(1, 'Why we catch colds', 'How they spread.', 28, 1),
    bait('Get over a cold in one second', 'Read to the end and it says "see part two".', 2),
    bait('The cold secret nobody tells you', 'Thirty photos, then an advert for blankets.', 3),
    bait('Eat THIS and the cold is gone', 'It never says what THIS is.', 1),
  ]),
  plain('iron', 'shirt ironing order', ['shirt', 'ironing', 'order'], 'Which part of a shirt to iron first', [
    ok(3, 'Collar, sleeves, front, back', 'One shirt in eight minutes, drawn step by step.', 18, 1),
    ok(2, 'Setting the right heat', 'A table by fabric. No sequence.', 10, 1),
    ok(2, 'Creases out without an iron', 'Steam does it. It says shirts work too.', 6, 2),
    ok(1, 'Buying a shirt that stays smooth', 'What fabric to look for.', 13, 1),
    bait('Ironing done in ten seconds', 'A ten-second clip of someone folding a shirt.', 2),
    bait('This order will amaze you', 'The amazing shirt ironing order is coming soon.', 1),
    bait('What laundries hide about ironing', 'No secret. Just a visit to a laundry.', 4),
  ]),
  plain('moving', 'day before moving house', ['day before', 'moving'], 'What to do one day before the move', [
    ok(3, 'The last 24 hours, hour by hour', 'Empty the fridge, pack valuables apart, call about gas.', 14, 1),
    ok(2, 'Start a month ahead', 'A long plan. The day before gets two lines at the end.', 8, 2),
    ok(2, 'Before you shift the fridge', 'When to empty it and switch it off. Fridge only.', 17, 1),
    ok(1, 'Where to find boxes', 'Sizes and places to ask.', 6, 1),
    bait('Skip this the day before and regret it', 'It asks for your number to send you "this".', 1),
    bait('I cried the day before moving', 'A story about a plant left behind. No tasks.', 5),
    bait('100 jobs for the day before', 'Three are written. The rest say "soon".', 3),
  ]),
];

const shifts = [
  shift('date', 'date ideas', ['date', 'ideas'], 'Things to cook with dates, the fruit', 2,
    { q: 'not the fruit, I mean going out with someone', terms: ['going out', 'evening', 'two'], want: 'Ideas for an evening for two' }, [
      two(3, 0, 'Sticky date pudding', 'Soak the fruit, blend, bake for forty minutes.', 20, 2),
      two(2, 0, 'Pitting dates quickly', 'Cut, twist, pull. That is all it covers.', 11, 1),
      two(2, 1, 'Dates and cheese for two', 'A plate, no cooking. Nice for an evening in.', 16, 1),
      two(0, 3, 'Ten cheap evenings for two', 'Night market, star map, a game of bowls. With prices.', 5, 2),
      two(0, 3, 'Going out when it rains', 'Indoor plans for couples, sorted by hour.', 8, 1),
      two(0, 2, 'Questions to break the ice', 'Good talk, but no places to go.', 13, 2),
      two(1, 0, 'How date palms grow', 'Five years until the first fruit.', 31, 0),
    ]),
  shift('ticket', 'cancel train ticket', ['cancel', 'train', 'ticket'], 'How to cancel a train ticket', 1,
    { q: 'actually just change the time', terms: ['change', 'time'], want: 'Moving a ticket to another departure' }, [
      two(3, 0, 'Cancelling and the fee', 'Where the button is, and the fee by hour.', 7, 2),
      two(2, 0, 'When the money comes back', 'Refund dates only.', 9, 2),
      two(2, 2, 'Cancel, then buy again', 'The long way round to change your time.', 12, 1),
      two(0, 3, 'Move to an earlier or later train', 'Keep the ticket and change the time in three taps.', 4, 1),
      two(0, 2, 'Tickets you can and cannot change', 'Sorts the types. Does not show how.', 6, 1),
      two(1, 1, 'A tour of the booking screen', 'Names every button and nothing more.', 15, 1),
      both(stuff('Train ticket bookmark', 'Paper craft with a fake cancel stamp and a train.', 10, 0)),
    ]),
  shift('gift', 'birthday gift for a child', ['birthday', 'gift', 'child'], 'A present for a young child', 2,
    { q: 'turns out she is turning fifteen', terms: ['fifteen', 'teen'], want: 'A present for a fifteen-year-old' }, [
      two(3, 1, 'Birthday gifts by age', 'Rich detail from one to ten. Above that it says "money".', 10, 2),
      two(2, 0, 'Blocks that last', 'One toy for four-year-olds, compared.', 7, 1),
      two(2, 0, 'Choosing picture books', 'For readers up to seven.', 18, 1),
      two(0, 3, 'Twenty things teens picked themselves', 'We asked a class of thirty.', 5, 2),
      two(0, 3, 'We asked a fifteen-year-old', 'What she wants and what she dreads.', 9, 1),
      two(1, 2, 'Gift cards that work anywhere', 'Safe for any age. Lists where to use them.', 14, 1),
      both(bait('The gift that made a child cry', 'It never says what the gift was.', 2)),
    ]),
  shift('banana', 'ripen bananas fast', ['ripen', 'banana', 'fast'], 'How to make green bananas ripe', 2,
    { q: 'too late, they went brown', terms: ['brown', 'overripe'], want: 'What to do with overripe bananas' }, [
      two(3, 0, 'Paper bag, one apple, one night', 'Green to yellow by morning.', 13, 2),
      two(2, 0, 'Warm shelf, cool shelf', 'Warmth helps a little. No times given.', 20, 1),
      two(2, 1, 'What happens inside the peel', 'Starch to sugar, from green to brown. One tip at the end.', 26, 1),
      two(0, 3, 'Brown ones make the best bread', 'Mash three, mix, bake for an hour.', 9, 2),
      two(0, 3, 'Five uses for overripe fruit', 'Ice cream, pancakes, smoothies and two more.', 6, 2),
      two(0, 2, 'Freeze them in slices', 'Buys you a month. One idea only.', 15, 1),
      both(stuff('Fast banana eating record', 'Ripe bananas, fast hands, a brown tie.', 3, 1)),
    ]),
];

const duos = [
  duo('spring', 'spring repair', ['spring', 'repair'], ['Fixing a metal spring in a sofa', 'Fixing up the garden in spring'], [
    two(3, 0, 'Sofa sinks in the middle?', 'Find the loose coil, clip it back, add a strap.', 12, 2),
    two(2, 0, 'Kinds of metal coils', 'Names and shapes. No fixing.', 13, 1),
    two(0, 3, 'Garden jobs after winter', 'Fence, soil, tools. A list for March and April.', 10, 2),
    two(0, 2, 'When the last frost ends', 'A map of dates to plan around.', 4, 2),
    two(2, 2, 'Fixing the garden swing seat', 'Swap the coil, oil the frame, ready for warm days.', 7, 1),
    two(1, 1, 'A small toolbox for home', 'Works for indoor and outdoor jobs.', 15, 1),
    both(bait('The repair that changed my spring', 'It never says what was repaired.', 6)),
  ]),
  duo('runner', 'start running', ['start', 'running'], ['A plan for the first weeks', 'Shoes for a first run'], [
    two(3, 0, 'Eight weeks to thirty minutes', 'Walk, jog, repeat. A table for each week.', 11, 2),
    two(2, 0, 'Slow enough to talk', 'About pace and nothing else.', 8, 1),
    two(0, 3, 'Choosing a first pair of shoes', 'Width and sole, for people new to it.', 6, 2),
    two(0, 2, 'Measure your feet at home', 'Trace them on paper. A little about shoes at the end.', 19, 1),
    two(2, 2, 'Before you start running', 'Half on shoes, half on the first week.', 7, 1),
    two(1, 1, 'My first club night', 'How it felt to turn up.', 3, 1),
    both(stuff('Running a shop: how to start', 'Start running your own corner shop.', 2, 2)),
  ]),
  duo('pizza', 'leftover pizza', ['leftover', 'pizza'], ['Keeping pizza until tomorrow', 'New dishes from old pizza'], [
    two(3, 0, 'Keep slices for a day', 'Airtight, cold, paper between. Which toppings go bad first.', 10, 2),
    two(2, 0, 'Bringing a hard crust back', 'About heating. Storage gets one line.', 14, 1),
    two(0, 3, 'Chopped into an omelette', 'Cut small, fry, pour in eggs.', 12, 2),
    two(0, 2, 'Things that become croutons', 'Crusts work too, it says, with a photo.', 9, 1),
    two(2, 2, 'Keep it or cook it?', 'Half fridge times, half a bake with old slices.', 5, 1),
    two(1, 0, 'Dough that stays soft', 'Baking tips. Oil helps it last.', 22, 2),
    both(stuff('Leftover pizza, a philosophy', 'Thoughts while looking at leftover pizza.', 16, 0)),
  ]),
];

const liars = [
  plain('laptop', 'laptop running hot', ['laptop', 'hot'], 'How to cool a laptop down', [
    ok(3, 'From dusty fan to cooling stand', 'Ways to bring the heat down, easiest first.', 9, 2),
    ok(2, 'Lift the back a little', 'One trick for better air flow.', 13, 1),
    ok(2, 'Find the program that heats it', 'Finds the cause. Does not cool anything.', 6, 2),
    ok(1, 'Make the battery last', 'One line says to keep the laptop out of the sun.', 18, 1),
    stuff('Hot noodles by my laptop', 'A review of eating hot soup at a hot desk.', 3, 1),
    bait('Never do this with a hot laptop', 'It never says what "this" is.', 2),
    negation('Why a laptop will not stay cool', 'Says there is no fix and you should give up.', 25, 1),
  ]),
  plain('swim', 'breathing when swimming', ['breath', 'swimming'], 'How to breathe while you swim', [
    ok(3, 'Out in the water, in at the side', 'From holding the wall to full front crawl.', 12, 1),
    ok(3, 'Always out of breath?', 'Three places where the rhythm breaks, and a drill for each.', 8, 2),
    ok(2, 'Getting your face wet', 'The first step for nervous swimmers only.', 20, 1),
    ok(1, 'What to pack for the pool', 'Cap, goggles, towel.', 5, 2),
    homonym('Breathing room: a swimming desk', 'Tidying a desk swimming in paper.', 7, 2),
    stuff('Swimming breathing swimming class', 'Breathing swimming call now swimming now.', 1, 0),
    bait('One breath made me a swimming star', 'She became a star. It never says how.', 3),
  ]),
  plain('soup', 'soup too salty', ['soup', 'salty'], 'How to save a soup that is too salty', [
    ok(3, 'Already put in too much salt?', 'More potatoes, more water, a splash of vinegar. With amounts.', 10, 2),
    ok(2, 'Bringing back a sauce', 'About sauces, but the same idea works.', 14, 1),
    ok(2, 'Comparing salt in stock cubes', 'Helps you choose. Too late once it boils.', 22, 1),
    ok(1, 'Basic soup shopping list', 'For your first pot.', 17, 2),
    negation('Soup is not soup unless it is salty', 'Tells you to add more salt.', 5, 1),
    homonym('Salty language in the soup queue', 'Rude words overheard at lunch.', 11, 0),
    bait('Salty soup? Just one spoon', 'One spoon of what? Members only.', 2),
  ]),
];

const finals = [
  plain('eclipse', 'how to watch this eclipse', ['watch', 'this', 'eclipse'], 'Watching the coming eclipse safely', [
    ok(3, 'The sun goes dark next week', 'Times by town and how to use dark glasses, on one page.', 0, 1),
    ok(2, 'A viewer from a cardboard box', 'Safe for your eyes. No dates.', 30, 2),
    ok(2, 'This month in the sky', 'Only the time of the eclipse, in one line.', 1, 1),
    ok(1, 'Why the sun gets covered', 'A drawing of sun, moon and earth.', 44, 1),
    stale(1, 'Watch this eclipse: full guide', 'Very detailed. It is about the one four years ago.', 48, 3),
    homonym('This watch is called Eclipse', 'A review of a wrist watch with a black face.', 1, 2),
    negation('I watched an eclipse with no glasses', 'He is proud of it. Do not copy this.', 6, 1),
  ], { fresh: true }),
  shift('seal', 'seal facts', ['seal', 'facts'], 'Facts about the sea animal', 2,
    { q: 'I meant the rubber seal on a jar', terms: ['rubber', 'jar'], want: 'Looking after a jar seal' }, [
      two(3, 0, 'How they sleep, hunt and dive', 'Thirty short facts about life on ice and in water.', 12, 2),
      two(2, 0, 'Pups in their first month', 'About the babies only.', 18, 1),
      two(0, 3, 'Lid leaks? Change the ring', 'How to size a rubber ring for a jar and fit it.', 9, 2),
      two(0, 3, 'Make a jar ring last', 'Wash by hand, dry flat, a drop of oil on the rubber.', 15, 1),
      two(0, 2, 'Testing a lid with water', 'Tells you if it leaks. Not what to do.', 7, 2),
      two(1, 0, 'Animals of the cold sea', 'One paragraph on seals.', 21, 1),
      both(stuff('Seal seal facts seal', 'Seal facts seal jar seal rubber seal call.', 1, 0)),
    ]),
  duo('bass', 'bass tips', ['bass', 'tips'], ['Tips for catching bass, the fish', 'Tips for playing bass guitar'], [
    two(3, 0, 'Where the big ones hide', 'Weeds at dawn, deep water at noon. Which bait to use.', 14, 2),
    two(2, 0, 'Knots for a strong line', 'Three knots. Nothing about where to go.', 20, 1),
    two(0, 3, 'Low notes, steady hands', 'Finger order, timing and a ten-minute drill.', 6, 2),
    two(0, 2, 'Changing thick strings', 'Only about strings.', 9, 1),
    two(1, 1, 'Songs for a quiet lake', 'He fishes with a guitar in the boat.', 11, 0),
    both(homonym('Bass in your car speakers', 'Tips for a louder boot.', 4, 3)),
    both(stuff('Bass tips bass bass tips', 'Tips bass tips top bass tips list.', 1, 0)),
  ]),
  plain('ndcg', 'how to score search ranking', ['score', 'search', 'ranking'], 'Measuring how good a result order is', [
    ok(3, 'Count the top more than the bottom', 'Grade each page, discount by position, divide by the best order. It is called nDCG.', 26, 1),
    ok(2, 'How far down is the first hit?', 'Looks at the first right page only. The rest is ignored.', 33, 1),
    ok(2, 'How many of the ten were right?', 'Counts hits but ignores their order.', 29, 2),
    offside(1, 'Search ranking graders wanted', 'A part-time job grading pages. Not how scores are made.', 17, 1),
    stuff('Search ranking search score top', 'Search ranking score search ranking boost search call.', 1, 1),
    bait('Score any ranking with one number', 'The number is behind a paywall.', 2),
    homonym('Search the talent show score sheet', 'Look up what the judges gave each singer.', 5, 2),
  ]),
];

export const en = {
  lang: 'en',
  chapters: { first, stuffing, staleness, homonyms, negations, baits, shifts, duos, liars, finals },
  extras: [],
};
