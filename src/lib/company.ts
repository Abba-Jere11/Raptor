export const RAG_COMPANY = {
  legalName: "Raptors Auto Group LLC",
  phoneDisplay: "+1 (425) 324-4669",
  phoneTel: "+14253244669",
  businessAddress: "3016 NE 140th St\nSeattle, Washington 98125, USA",
  publicEmail: "ceo@raptorsag.com",
  instagramUrl: "https://www.instagram.com/raptorsautogroup?avpt=cG9vYW81OHg0ZXdi",
  websiteUrl: "https://raptorsag.com",
  tagline: "Exceptional Vehicles. Extraordinary Access.",
  businessAddressParts: {
    streetAddress: "3016 NE 140th St",
    addressLocality: "Seattle",
    addressRegion: "WA",
    postalCode: "98125",
    addressCountry: "US",
  },
  correspondenceAddress: "101 Skyline Dr\nArlington, Wisconsin, USA",
  zelleEmail: "thedoubleraptor@gmail.com",
  bank: {
    name: "Bank of America, N.A.",
    accountName: "Raptors Auto Group LLC",
    accountNumber: "138136976352",
    routingNumber: "026009593",
    swiftCode: "BOFAUS3N",
    address: "222 Broadway, New York, NY 10038",
  },
} as const;

export function companyWireLines() {
  return [
    `Bank: ${RAG_COMPANY.bank.name}`,
    `Account name: ${RAG_COMPANY.bank.accountName}`,
    `Account number: ${RAG_COMPANY.bank.accountNumber}`,
    `Routing number: ${RAG_COMPANY.bank.routingNumber}`,
    `SWIFT: ${RAG_COMPANY.bank.swiftCode}`,
    `Bank address: ${RAG_COMPANY.bank.address}`,
  ];
}
