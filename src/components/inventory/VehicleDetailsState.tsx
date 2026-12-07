"use client";

import { createContext, useContext, useState } from "react";

type VehicleDetailsStateValue = {
  destinationId: string;
  setDestinationId: (id: string) => void;
  quoteOpen: boolean;
  setQuoteOpen: (open: boolean) => void;
  detailsOpen: boolean;
  setDetailsOpen: (open: boolean) => void;
};

const VehicleDetailsState = createContext<VehicleDetailsStateValue | null>(null);

export function VehicleDetailsProvider({ children, initialQuote = false }: { children: React.ReactNode; initialQuote?: boolean }) {
  const [destinationId, setDestinationId] = useState("");
  const [quoteOpen, setQuoteOpen] = useState(initialQuote);
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <VehicleDetailsState.Provider value={{ destinationId, setDestinationId, quoteOpen, setQuoteOpen, detailsOpen, setDetailsOpen }}>
      {children}
    </VehicleDetailsState.Provider>
  );
}

export function useVehicleDetailsState() {
  const state = useContext(VehicleDetailsState);
  if (!state) throw new Error("Vehicle detail interactions must be used within VehicleDetailsProvider.");
  return state;
}
