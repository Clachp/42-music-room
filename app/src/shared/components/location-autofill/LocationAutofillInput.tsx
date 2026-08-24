import { IonIcon, IonInput, IonItem, IonLabel, IonList, IonSpinner } from '@ionic/react';
import { closeCircleOutline, locationOutline } from 'ionicons/icons';
import React, { useEffect, useRef, useState } from 'react';
import './LocationAutofillInput.css';

interface BANFeature {
  type: string;
  geometry: {
    type: string;
    coordinates: [number, number]; // [longitude, latitude]
  };
  properties: {
    label: string;
    housenumber?: string;
    street?: string;
    postcode?: string;
    city?: string;
    context?: string;
  };
}

interface BANResponse {
  features: BANFeature[];
}

interface Props {
  value?: string | null;
  onSelectLocation: (location: string, latitude: number, longitude: number) => void;
  onClearLocation?: () => void;
  placeholder?: string;
  label?: string;
}

export const LocationAutofillInput: React.FC<Props> = ({
  value = '',
  onSelectLocation,
  onClearLocation,
  placeholder = 'Type a French address (e.g., 10 Rue de la Paix, Paris)...',
  label = 'Event Location'
}) => {
  const [query, setQuery] = useState(value ?? '');
  const [suggestions, setSuggestions] = useState<BANFeature[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setQuery(value ?? '');
  }, [value]);

  const handleInputChange = (text: string) => {
    setQuery(text);

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    if (!text || text.trim().length < 3) {
      setSuggestions([]);
      setShowDropdown(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    debounceTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(text.trim())}&limit=5`
        );
        if (res.ok) {
          const data = (await res.json()) as BANResponse;
          setSuggestions(data.features || []);
          setShowDropdown(true);
        } else {
          setSuggestions([]);
        }
      } catch (err) {
        console.error('BAN address search error:', err);
        setSuggestions([]);
      } finally {
        setIsLoading(false);
      }
    }, 300);
  };

  const handleSelectFeature = (feature: BANFeature) => {
    const addressLabel = feature.properties.label;
    const [longitude, latitude] = feature.geometry.coordinates;

    setQuery(addressLabel);
    setSuggestions([]);
    setShowDropdown(false);
    onSelectLocation(addressLabel, latitude, longitude);
  };

  const handleClear = () => {
    setQuery('');
    setSuggestions([]);
    setShowDropdown(false);
    onClearLocation?.();
  };

  return (
    <div className="location-autofill-container">
      <div className="location-input-wrapper">
        <IonInput
          label={label}
          labelPlacement="stacked"
          placeholder={placeholder}
          value={query}
          onIonInput={(e) => handleInputChange(e.detail.value ?? '')}
        />
        {isLoading && <IonSpinner name="crescent" className="location-spinner" />}
        {query && !isLoading && (
          <button
            type="button"
            className="location-clear-btn"
            onClick={handleClear}
            aria-label="Clear location"
          >
            <IonIcon icon={closeCircleOutline} />
          </button>
        )}
      </div>

      {showDropdown && suggestions.length > 0 && (
        <IonList className="location-suggestions-list">
          {suggestions.map((feature, idx) => (
            <IonItem
              button
              key={`${feature.properties.label}-${idx}`}
              onClick={() => handleSelectFeature(feature)}
              lines="full"
            >
              <IonIcon icon={locationOutline} slot="start" color="primary" />
              <IonLabel className="ion-text-wrap">
                <h2>{feature.properties.label}</h2>
                {feature.properties.context && <p>{feature.properties.context}</p>}
              </IonLabel>
            </IonItem>
          ))}
        </IonList>
      )}
    </div>
  );
};
