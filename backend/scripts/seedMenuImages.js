require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Restaurant = require("../models/Restaurant");
const FoodItem = require("../models/FoodItem");

const IMAGE_DIR = path.join(__dirname, "..", "..", "src", "components", "thirdpage");

const SAMPLE_MENU = [
  { name: "Classic Cheeseburger", category: "Burgers", price: 1200, file: "classiccheeseburger.png", description: "Grilled beef patty, cheddar, tomato and garlic aioli." },
  { name: "Crispy Chicken Burger", category: "Burgers", price: 1100, file: "crispychickenburger.png", description: "Crispy fried chicken, lettuce and spicy mayo." },
  { name: "Margherita Pizza", category: "Pizza", price: 1800, file: "margheritapizza.png", description: "Fresh tomato, mozzarella and basil." },
  { name: "BBQ Chicken Pizza", category: "Pizza", price: 2100, file: "bbqpizza.png", description: "Smoky BBQ chicken with red onion." },
  { name: "French Fries", category: "Sides", price: 450, file: "frenchfries.png", description: "Hand-cut, double-fried and salted." },
  { name: "Fresh Garden Salad", category: "Sides", price: 650, file: "freshsalad.png", description: "Seasonal greens with lemon dressing." },
  { name: "Iced Tea", category: "Drinks", price: 350, file: "icedtea.png", description: "Chilled lemon iced tea." },
  { name: "Fresh Juice", category: "Drinks", price: 400, file: "freshjuice.png", description: "Seasonal fruit, no added sugar." },
];

(async () => {
  await connectDB();
  const slug = process.env.SEED_RESTAURANT_SLUG || "dine-connect";
  const restaurant = await Restaurant.findOne({ slug });
  if (!restaurant) throw new Error(`Restaurant "${slug}" not found. Start the backend once with ADMIN_* set.`);

  for (const dish of SAMPLE_MENU) {
    const image = { data: fs.readFileSync(path.join(IMAGE_DIR, dish.file)), contentType: "image/png" };
    const existing = await FoodItem.findOne({ restaurantId: restaurant._id, name: dish.name });
    if (existing) {
      if (!existing.image?.data) {
        existing.image = image;
        await existing.save();
        console.log(`Image added: ${dish.name}`);
      } else {
        console.log(`Skipped: ${dish.name}`);
      }
      continue;
    }
    await FoodItem.create({
      restaurantId: restaurant._id,
      name: dish.name,
      category: dish.category,
      description: dish.description,
      price: dish.price,
      available: true,
      image,
    });
    console.log(`Created: ${dish.name}`);
  }
  await mongoose.disconnect();
  console.log("Done.");
})().catch(async (error) => {
  console.error(error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});