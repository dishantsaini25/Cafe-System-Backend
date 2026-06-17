/**
 * Bulk seed: 210+ review templates for Beanstalk Cat Cafe, Jaipur
 * Run: node prisma/seed-reviews-bulk.js
 */
"use strict";

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

// ─────────────────────────────────────────────────────────────────────────────
// RAW CONTENT BANKS  (rating → category → phrases)
// ─────────────────────────────────────────────────────────────────────────────

const FIVE_STAR = {
  "Food": [
    "The cold coffee here is hands down the best in Jaipur! 🙌",
    "Strawberry shake was the highlight of my entire visit — absolutely divine!",
    "Every bite of the cat-shaped cookies was pure joy. Presentation 10/10!",
    "The pasta was creamy, fresh, and perfectly seasoned. Loved every bite!",
    "Tried the matcha latte and I'm obsessed. Coming back every week for sure.",
    "Sandwich was loaded and fresh. Way better than I expected!",
    "The dessert platter is a must-try. Beautiful presentation aur taste bhi kamaal!",
    "Honestly the best brownie I've ever had. Warm, gooey, and perfect with ice cream.",
    "The menu variety is impressive — something for everyone. Loved the vegan options!",
    "Fresh ingredients, generous portions, and great taste. What more could you ask for?",
    "The waffles were absolutely fluffy and the maple syrup was chef's kiss 🍁",
    "Chai latte mein woh perfect balance tha — not too sweet, not too bland.",
    "The nachos were crispy and the dip was homemade. Pure comfort food!",
    "Smoothie bowl was Instagram-worthy AND delicious. Rare combo! 📸",
    "The croissant was buttery and flaky — felt like a Parisian cafe in Jaipur!",
    "Food quality is consistently excellent. Never disappoints on repeat visits.",
    "The loaded fries are dangerously good. You have been warned 😄",
    "Every single item we ordered was fresh and hot. Superb kitchen!",
    "The iced americano hit different here. Something special about their coffee beans.",
    "Cat-themed plating hai toh presentation hi alag level ka hai! Loved it 🐱",
  ],
  "Vibe": [
    "Vibe ekdum top notch hai! Cozy, warm, and beautifully decorated.",
    "Walking in felt like entering a luxury lounge. The aesthetic is unreal!",
    "Best place for cat lovers in Jaipur — hands down. 🐾",
    "The lighting, the music, the decor — everything is perfectly curated.",
    "Felt completely at peace here. This place has a magical energy about it.",
    "Quiet luxury vibes — nothing is overdone, everything is tasteful.",
    "The whole ambience screams 'stay longer and order more'! ☕",
    "Even the washrooms are aesthetically done. Attention to detail is commendable.",
    "Perfect date spot! Romantic, cozy, and intimate without being over the top.",
    "The warm golden lighting makes everything look beautiful. A photographer's dream!",
    "Ek baar aao toh bar bar aana chahiye. The place just pulls you back!",
    "Music playlist was on point — lo-fi beats with the perfect volume.",
    "Premium feel without the premium attitude. That's rare and refreshing!",
    "Jaipur mein itna cozy cafe nahi dekha. This is now my happy place 🏡",
    "The cat-themed decor is subtle yet charming. Not overdone at all.",
    "Indoor seating with the cats roaming freely — surreal and beautiful experience.",
    "Felt like a 5-star experience at a very reasonable price. Impressed!",
    "The entire space is Instagrammable. Every corner is a photo opportunity!",
    "Stepped in after a tiring day and the vibe instantly lifted my mood. 💛",
    "Easily the most unique cafe experience I've had anywhere in Rajasthan!",
  ],
  "Service": [
    "Staff is incredibly warm and welcoming. Made us feel at home instantly.",
    "The waiter remembered our preferences from last visit. That's next-level service!",
    "Service was prompt, polite, and professional. 5 stars isn't enough!",
    "The team here is genuinely passionate about making guests happy. It shows!",
    "Asked for a recommendation and the staff gave us the best suggestion. Thank you!",
    "Quick service without making us feel rushed. Perfect balance!",
    "The staff knows the menu inside-out. Expert recommendations every time.",
    "Extremely courteous staff — greeted with a smile from the moment we walked in.",
    "Service mein koi complaint nahi. Literally zero. Sab perfect tha!",
    "Staff interactions feel genuine, not scripted. That human touch makes all the difference.",
    "They accommodated our special dietary request without any fuss. Loved that!",
    "The host was attentive without hovering. Exactly the right balance!",
    "Our order was taken in under 2 minutes and arrived in under 10. Superb!",
    "Staff went above and beyond to make our anniversary special here. 🎂",
    "Polite, friendly, and always smiling. Best service team in Jaipur!",
  ],
  "Cat Interaction": [
    "The cats are so well-groomed and healthy. You can tell they are loved here! 🐱",
    "A fluffy orange cat sat on my lap for 20 minutes. I never wanted to leave!",
    "Cat interaction experience is unlike anything else. Therapeutic and magical!",
    "The cats are trained so well — friendly without being intrusive. Perfect!",
    "Billi ne mere upar jump kiya aur mera dil jeet liya 😂❤️ Best moment!",
    "So many different cat personalities — playful ones, lazy ones, shy ones. Love them all!",
    "The cats are clearly happy and healthy. The cafe takes such good care of them.",
    "My anxiety completely melted away when the cats came around. Natural therapy! 🐾",
    "Brought my kids and they had the time of their lives with the cats. Priceless!",
    "The cats here have more personality than most people I know 😄 Absolutely loved it!",
    "You can tell each cat has a name and the staff knows their individual traits. So wholesome!",
  ],
};

const FOUR_STAR = {
  "Food": [
    "Really good food overall. The pasta could use a little more seasoning but still enjoyable.",
    "Coffee was great! Took a bit longer than expected but definitely worth the wait.",
    "The menu has some excellent options. Prices are slightly on the higher side but fair.",
    "Enjoyed the food thoroughly. Would love to see more variety in the snacks section.",
    "The cold coffee and brownie combo is a solid choice. Both were quite good!",
    "Good quality ingredients and nice presentation. The sandwich was the standout.",
    "Tasty food, reasonable portions. Dessert menu could be a bit more experimental.",
    "The latte art was beautiful and the taste matched the looks. Happy customer!",
    "Overall a satisfying food experience. The burger was particularly impressive.",
    "Nice food at a fair price. Would have loved a slightly larger portion size!",
    "The chai was authentic and comforting. A small improvement in serving temperature needed.",
    "Menu is well-curated. Tried 3 items and all were above average. One being just OK.",
    "The pizza was good but not exceptional. Everything else on the table was excellent though!",
    "Fresh food, good taste. Just wish they had more seasonal specials on the menu.",
    "Solid 4/5 for food. The mango shake was the clear winner of our order!",
  ],
  "Vibe": [
    "Really lovely ambience. Gets a bit noisy on weekends but still enjoyable.",
    "Beautiful cafe with great decor. Could use slightly better air conditioning.",
    "Love the aesthetic here. A few more power outlets for work would be perfect.",
    "The vibe is genuinely premium. Music was a tad loud during our visit.",
    "Cozy and well-designed space. Weekends can get crowded, so weekday visits are better.",
    "Great atmosphere overall. The cat play area could be a little more spacious.",
    "Jaipur mein best ambience cafes mein se ek. Minor issues with seating comfort.",
    "Elegant interiors and warm lighting. Would benefit from a dedicated quiet zone.",
    "The decor is thoughtful and beautiful. Some tables are a bit too close together.",
    "Overall a very pleasant environment. Would love softer background music sometimes.",
    "Aesthetically pleasing space. The waiting area during rush hours can be uncomfortable.",
    "Great place to spend an afternoon. A rooftop seating area would make it perfect!",
    "The cat-themed decor hits just right. Parking access needs to be improved though.",
    "Clean, bright, and well-maintained. Could do with a few more power points.",
    "Lovely interior and great vibe. Better WiFi would make it perfect for remote work!",
  ],
  "Service": [
    "Staff is friendly and helpful. Service was a little slow during peak hours.",
    "Good service overall. One small miscommunication with our order but resolved quickly.",
    "Polite and attentive staff. Would appreciate slightly faster table clearance.",
    "Generally excellent service. One staff member seemed a bit distracted but rest were great.",
    "Staff is well-trained and courteous. Rush hour service could be smoother.",
    "Nice interactions with the team. Menu explanations could be more detailed.",
    "Friendly service, minor delays on weekend. Otherwise a very pleasant experience.",
    "Good service recovery when our order was slightly delayed. Appreciated the honesty.",
    "The hospitality is genuinely good. Just needs a little more consistency.",
    "Staff amiable and professional. Wish there were more staff members during busy hours.",
  ],
  "Cat Interaction": [
    "The cats were lovely! Some were a bit shy on our visit but still adorable.",
    "Enjoyed the cats a lot. A few were napping the whole time but still a cute experience!",
    "Really enjoyable cat interaction. Would love more information about each cat's name/story.",
    "The cats are healthy and happy. One was a little too playful with my food 😄",
    "Great experience with the cats. A printed cat profile card for each would be a fun touch!",
    "The cats made the visit special. More designated cat-human interaction zones would be nice.",
    "Billiyan ekdum cute thi! Ek toh mere bag pe baith gayi 😂 Great experience overall.",
    "Lovely cats, well-cared for. Would appreciate a few more interactive toys in the space.",
    "The cats are the highlight for sure. Wish the visit window was a bit longer.",
    "Cat interaction was fun and memorable. A quick intro session would make it even better!",
  ],
};

const THREE_STAR = {
  "Food": [
    "Food was average. Expected more given the ambience and pricing.",
    "The coffee was okay but nothing extraordinary. Felt slightly overpriced for the quality.",
    "Menu looks great but the execution was a bit inconsistent. Had better and worse dishes.",
    "The sandwich was decent. The fries were unfortunately a little cold when served.",
    "Taste was okay, not outstanding. The presentation was better than the actual flavour.",
    "Items took quite long to arrive. Quality was average when it finally came.",
    "The smoothie was watered down. Would have preferred a thicker consistency.",
    "Food is decent but not something I'd specifically come back for. Just okay.",
    "The dessert was too sweet for my taste. More balanced options would be nice.",
    "Average food experience. Nothing bad, nothing great. Mehnga thoda zyada lag raha tha.",
  ],
  "Vibe": [
    "Ambience is nice but gets extremely noisy and crowded on weekends.",
    "The decor is pretty but the temperature inside was uncomfortably warm.",
    "Nice place but the hygiene in some corners needs attention.",
    "Aesthetically good but the music was too loud to have a proper conversation.",
    "Decent place but the seating arrangements are a bit uncomfortable for longer stays.",
    "The vibe is okay but feels slightly overrated compared to the actual experience.",
    "Looks good on photos but in person it feels a bit cramped.",
    "Nice interior but the overall maintenance could be better.",
    "Average experience. The ambience photos on social media are more impressive than reality.",
    "The place is okay. Nothing particularly memorable about the atmosphere.",
  ],
  "Service": [
    "Service was slow and staff seemed understaffed during our visit.",
    "Staff was polite but didn't seem very knowledgeable about the menu.",
    "Had to ask for the bill multiple times. Service needs improvement.",
    "The team is friendly but follow-through on orders needs work.",
    "Average service. Our order was wrong once and correction took too long.",
    "Staff was okay but not particularly attentive. Expected more.",
    "Service was neither bad nor great. Just about acceptable for the price point.",
    "Had to wait a long time to get someone's attention. Not ideal.",
    "Service quality is inconsistent — great sometimes, average other times.",
    "The service needs more training, especially for busy hours.",
  ],
};

const TWO_STAR = {
  "Food": [
    "The food was disappointing — quality didn't match the price at all.",
    "Ordered a latte and it came lukewarm. Not acceptable for the price.",
    "The sandwich was stale and the bread was not fresh. Very disappointing.",
    "Overpriced for what you get. The portions are too small for the cost.",
    "The dessert was too sweet and the chocolate cake tasted artificial.",
    "Waited 45 minutes for two drinks. Way too long with no apology.",
    "The food looked great on the menu but tasted very ordinary.",
    "Hygiene of food presentation was questionable. Found a hair in my dish.",
    "The pasta was undercooked and returned cold. Won't order food here again.",
    "Jitna mahnga hai utna taste nahi tha. Disappointed overall.",
  ],
  "Service": [
    "Staff was rude when we asked about the wait time. Unacceptable behavior.",
    "Our order was completely forgotten. Had to remind them twice.",
    "The waiter was dismissive and unhelpful when we had a complaint.",
    "Waited 20 minutes just to get someone to take our order. Very poor.",
    "Staff seemed disinterested and distracted throughout our visit.",
    "Billing was incorrect and the staff was not apologetic about the mistake.",
    "No one greeted us when we entered. Felt unwelcome from the start.",
    "The staff argued with us instead of resolving the issue politely.",
    "Very poor service experience. The food quality only made things worse.",
    "Felt completely ignored as a customer. Staff was chatting amongst themselves.",
  ],
};

const ONE_STAR = {
  "Food": [
    "The food was absolutely terrible. Completely inedible. Will not return.",
    "Found a foreign object in my food. Raised the issue and staff was dismissive.",
    "The worst cold coffee I've ever had. Tasted like diluted milk.",
    "Raw chicken in my burger. This is a serious health and safety concern!",
    "Stale pastries served without any apology. Complete waste of money.",
    "The food smelled off. Returned it and was charged anyway. Disgraceful.",
    "Quality has gone completely downhill. Used to be good — now absolutely not.",
  ],
  "Service": [
    "The staff was outright rude and disrespectful. No excuse for such behavior.",
    "Management refused to acknowledge a genuine complaint. Zero accountability.",
    "Our table was given to someone else despite a confirmed reservation.",
    "Waited over an hour for food with no updates. Zero communication from staff.",
    "The worst customer service experience I've ever had at any restaurant.",
    "Staff laughed when I complained. That is absolutely unacceptable.",
    "No apology offered when they messed up our entire order. Embarrassing.",
  ],
  "Vibe": [
    "The place was filthy. Tables not cleaned, floor dirty. Unacceptable.",
    "The bathroom was in a terrible state. Reflects very poorly on the establishment.",
    "Overcrowded, noisy, chaotic. Nothing like what's shown on social media.",
    "Music was so loud we couldn't hear each other speak. Left early.",
    "The 'luxury' vibe on Instagram is completely misleading. Very ordinary in person.",
    "Dirty cutlery, sticky tables — hygiene is clearly not a priority here.",
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// BUILD TEMPLATE ARRAY
// ─────────────────────────────────────────────────────────────────────────────

function buildTemplates() {
  const all = [];

  const add = (rating, bank) => {
    for (const [category, comments] of Object.entries(bank)) {
      for (const comment of comments) {
        all.push({ rating, comment, category, isActive: true });
      }
    }
  };

  add(5, FIVE_STAR);   // 20+20+15+11 = 66
  add(4, FOUR_STAR);   // 15+15+10+10 = 50
  add(3, THREE_STAR);  // 10+10+10    = 30
  add(2, TWO_STAR);    // 10+10       = 20
  add(1, ONE_STAR);    // 7+7+6       = 20

  return all;
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────────────────────────────────────

async function main() {
  const templates = buildTemplates();

  // Count by rating
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const t of templates) counts[t.rating]++;

  console.log("\n📊 Templates to be seeded:");
  console.log(`  ⭐⭐⭐⭐⭐  5-star : ${counts[5]}`);
  console.log(`  ⭐⭐⭐⭐   4-star : ${counts[4]}`);
  console.log(`  ⭐⭐⭐    3-star : ${counts[3]}`);
  console.log(`  ⭐⭐     2-star : ${counts[2]}`);
  console.log(`  ⭐      1-star : ${counts[1]}`);
  console.log(`  TOTAL          : ${templates.length}\n`);

  console.log("Inserting into database...");

  // Batch insert in chunks of 50
  const CHUNK = 50;
  let inserted = 0;
  for (let i = 0; i < templates.length; i += CHUNK) {
    const batch = templates.slice(i, i + CHUNK);
    await prisma.reviewTemplate.createMany({ data: batch, skipDuplicates: false });
    inserted += batch.length;
    process.stdout.write(`  Inserted ${inserted}/${templates.length}\r`);
  }

  console.log(`\n✅ Done! ${inserted} templates added successfully.\n`);
}

main()
  .catch((err) => { console.error("❌ Seed failed:", err.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
