import React from 'react';
import {
  Armchair,
  Hammer,
  Soup,
  Speaker,
  Table2,
  Tent,
} from 'lucide-react';
import type { RentalProduct } from './types';

interface Props {
  iconKey: RentalProduct['iconKey'];
  className?: string;
}

export const ProductIcon: React.FC<Props> = ({ iconKey, className = 'w-6 h-6' }) => {
  switch (iconKey) {
    case 'chair':
      return <Armchair className={className} />;
    case 'table':
      return <Table2 className={className} />;
    case 'vessel':
      return <Soup className={className} />;
    case 'speaker':
      return <Speaker className={className} />;
    case 'tent':
      return <Tent className={className} />;
    case 'drill':
      return <Hammer className={className} />;
  }
};
