import type { ImageInput } from '@kanoza/image-library';

// Photographs from Wikimedia Commons, CC0 or public domain; credits in public/images/CREDITS.md.
// Served from the apps' /images folder (see each app's Vite or Angular asset setting).
const photos = [
  { file: 'lake-mountain-landscape.jpg', title: 'Mountain lake', width: 1000, height: 666 },
  { file: 'el-yaque-beach-sunset-2.jpg', title: 'Beach at sunset', width: 1000, height: 454 },
  { file: 'chateau-frontenac-illuminated-at-night-i.jpg', title: 'Quebec at night', width: 1000, height: 640 },
  { file: 'hong-kong-skyscrapers-in-a-night-of-typh.jpg', title: 'Hong Kong skyline', width: 1000, height: 664 },
  { file: 'price-building-illuminated-at-night-in-q.jpg', title: 'Price Building', width: 1000, height: 650 },
  { file: 'quezon-city-skyline-at-night-10sep2025.jpg', title: 'City lights', width: 1000, height: 750 },
  { file: 'autumn-forest-path-with-tall-trees.jpg', title: 'Autumn forest path', width: 1000, height: 666 },
  { file: 'sossusvlei-dunes-namib.jpg', title: 'Namib dunes', width: 1000, height: 750 },
  { file: 'utah-dunes-landscape-west-desert-distric.jpg', title: 'Utah dunes', width: 1000, height: 657 },
  { file: 'grand-canyon-tapeats-sandstone-0113b-fli.jpg', title: 'Canyon sandstone', width: 1000, height: 665 },
  { file: 'grand-canyon-tapeats-sandstone-0115b-fli.jpg', title: 'Canyon rock layers', width: 1000, height: 665 },
  { file: 'amundsen-scott-marsstation-ray-h-edit.jpg', title: 'Polar aurora', width: 1000, height: 666 },
  { file: 'aurora-australis-dancing-over-an-led-ill.jpg', title: 'Aurora over ice', width: 1000, height: 662 },
  { file: 'aurora-borealis-over-eielson-air-force-b.jpg', title: 'Northern lights', width: 1000, height: 652 },
  { file: 'herzog-friedrich-stra-e-in-innsbruck-s-h.jpg', title: 'Innsbruck old town', width: 1000, height: 666 },
  { file: 'rocky-cliffs-line-the-southwestern-coast.jpg', title: 'Rocky coast', width: 1000, height: 673 },
] as const;

export const demoImages: ImageInput[] = photos.map(({ file, title, width, height }) => ({
  id: file.replace('.jpg', ''),
  src: `/images/${file}`,
  title,
  width,
  height,
  contentType: 'image/jpeg',
}));
