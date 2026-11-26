const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const DATA_URL_PATTERN = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

function parseImageInput(value) {
  if (value === "" || value === null) return { data: null, contentType: "" };

  const match = typeof value === "string" ? DATA_URL_PATTERN.exec(value) : null;
  if (!match) {
    const error = new Error("Image must be a PNG, JPEG or WebP file.");
    error.status = 400;
    throw error;
  }

  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) {
    const error = new Error("Image must be smaller than 2 MB.");
    error.status = 400;
    throw error;
  }

  return { data: buffer, contentType: match[1] };
}

const imageToDataUrl = (image) =>
  image?.data && image?.contentType
    ? `data:${image.contentType};base64,${Buffer.from(image.data).toString("base64")}`
    : "";

const serializeFoodItem = (item) => ({
  _id: item._id,
  id: String(item._id),
  restaurantId: item.restaurantId,
  name: item.name,
  category: item.category,
  description: item.description || "",
  price: item.price,
  available: item.available,
  customizationEnabled: item.customizationEnabled !== false,
  img: imageToDataUrl(item.image),
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

module.exports = { parseImageInput, imageToDataUrl, serializeFoodItem };