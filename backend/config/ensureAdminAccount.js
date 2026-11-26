const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Restaurant = require("../models/Restaurant");
const Staff = require("../models/Staff");

const ensureAdminAccount = async () => {
  const username = (process.env.ADMIN_USERNAME || "")
    .trim()
    .toLowerCase();

  const password = process.env.ADMIN_PASSWORD || "";

  if (!username && !password) {
    console.warn(
      "Admin account provisioning skipped: credentials are not configured."
    );
    return;
  }

  if (!username || !password) {
    throw new Error(
      "Set both ADMIN_USERNAME and ADMIN_PASSWORD."
    );
  }

  if (password.length < 8) {
    throw new Error(
      "ADMIN_PASSWORD must be at least 8 characters."
    );
  }

  let adminUser = await User.findOne({ username });

  if (adminUser) {
    if (adminUser.role !== "admin") {
      throw new Error(
        `Username "${username}" already belongs to a non-admin user.`
      );
    }
  } else {
    const email = (
      process.env.ADMIN_EMAIL ||
      `${username}@dineconnect.local`
    ).trim().toLowerCase();

    const fullName = (
      process.env.ADMIN_NAME ||
      "DineConnect Administrator"
    ).trim();

    adminUser = await User.create({
      fullName,
      email,
      username,
      passwordHash: await bcrypt.hash(password, 12),
      role: "admin",
    });

    console.info(`Provisioned admin account "${username}".`);
  }

  let restaurant = await Restaurant.findOne({
    slug: "dine-connect",
  });

  if (!restaurant) {
    restaurant = await Restaurant.create({
      name: "Dine Connect",
      slug: "dine-connect",
      ownerId: adminUser._id,
      currency: "LKR",
    });

    console.info('Created restaurant "Dine Connect".');
  } else {
    console.info('Restaurant "Dine Connect" is ready.');
  }

  if (!adminUser.restaurantId?.equals(restaurant._id)) {
    adminUser.restaurantId = restaurant._id;
    await adminUser.save();
    console.info(`Assigned restaurant to admin "${username}".`);
  }

  await Staff.updateMany(
    { adminId: adminUser._id, restaurantId: null },
    { $set: { restaurantId: restaurant._id } }
  );

  console.info(`Admin account "${username}" is ready.`);
};

module.exports = ensureAdminAccount;