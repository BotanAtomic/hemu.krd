// Fixed public collections. Never forward a location, search or attribute supplied by a visitor.
const car = { category: "vehicles", subtype: "car" };
const phone = { category: "electronics", type: "phone" };
const house = { category: "property", propertyType: "house", listingType: "for_sale" };
const apartment = { category: "property", propertyType: "apartment", listingType: "for_rent" };
const cityIds = { erbil: "1", sulaymaniyah: "2", duhok: "3" };

export const collections = new Map();
function add(city, slug, filters, label) {
  const key = `${city}/${slug}`;
  collections.set(key, { key, city, slug, label, filters: { locationId: cityIds[city], ...filters } });
}
for (const city of Object.keys(cityIds)) add(city, "cars", car);
for (const city of ["erbil", "sulaymaniyah"]) {
  add(city, "houses", house);
  add(city, "phones", phone);
  add(city, "phones/apple", { ...phone, brand: "apple" }, "Apple");
  add(city, "cars/toyota", { ...car, make: "toyota" }, "Toyota");
}
add("erbil", "apartments-for-rent", apartment);
add("erbil", "phones/samsung", { ...phone, brand: "samsung" }, "Samsung");
for (const [make, name] of Object.entries({
  hyundai: "Hyundai", kia: "Kia", nissan: "Nissan", ford: "Ford", chevrolet: "Chevrolet",
  bmw: "BMW", mercedes_benz: "Mercedes-Benz",
})) {
  add("erbil", `cars/${make.replaceAll("_", "-")}`, { ...car, make }, name);
}
// Search can return related models. A card must still carry this exact make/brand and model.
add("erbil", "cars/toyota/corolla", { ...car, make: "toyota", model: "Corolla" }, "Toyota Corolla");
add("erbil", "cars/toyota/land-cruiser", { ...car, make: "toyota", model: "Land Cruiser" }, "Toyota Land Cruiser");
add("erbil", "cars/hyundai/tucson", { ...car, make: "hyundai", model: "Tucson" }, "Hyundai Tucson");
add("erbil", "phones/apple/iphone-15", { ...phone, brand: "apple", model: "iPhone 15" }, "iPhone 15");
