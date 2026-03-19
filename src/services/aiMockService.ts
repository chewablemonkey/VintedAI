export interface VintedListing {
  title: string;
  description: string;
  brand: string;
  color: string;
  size: string;
  defects: string;
  estimatedDateOfManufacture: string;
  condition: string;
  category: string;
  suggestedPrice: string;
}

export interface EnhancementResponse {
  listingDetails: VintedListing;
  filters: {
    brightness: number;
    contrast: number;
    saturation: number;
  };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const generateMockListing = async (_imageUrl: string): Promise<EnhancementResponse> => {
  return new Promise((resolve) => {
    // Simulate API delay
    setTimeout(() => {
      resolve({
        listingDetails: {
          title: "Vintage Streetwear Graphic Tee",
          description: "Awesome vintage graphic tee in great condition. Minimal fading, perfect for streetwear outfits. Measurements available upon request.",
          brand: "Vintage",
          color: "Faded Black",
          size: "Large (L)",
          defects: "Minor pinhole near the bottom hem, slight cracking on the graphic.",
          estimatedDateOfManufacture: "Late 1990s",
          condition: "Very Good",
          category: "Men / Clothes / Tops & t-shirts / T-shirts",
          suggestedPrice: "£25.00"
        },
        filters: {
          brightness: 1.1,
          contrast: 1.05,
          saturation: 1.1,
        }
      });
    }, 3500); // 3.5 second simulation exactly for loader effects
  });
};
