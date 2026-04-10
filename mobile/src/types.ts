export interface Voter {
  id: number;
  voter_id: string;
  serial_no: number;
  name: string;
  relation_type: string | null;
  relation_name: string | null;
  house_number: string | null;
  age: number;
  gender: 'Male' | 'Female' | 'Third Gender';
  part_no: number;
  constituency_no: number;
  constituency_name: string;
  section_name: string | null;
  polling_station: string | null;
  pin_code: string | null;
  district: string | null;
  is_active: number;
  is_supplement: number;
  is_modified: number;
}

export interface Filters {
  gender: 'All' | 'Male' | 'Female';
  minAge: number | null;
  maxAge: number | null;
}

export type SortKey = 'relevance' | 'name' | 'age' | 'serial_no';

export interface SearchArgs {
  query: string;
  filters: Filters;
  sort: SortKey;
  limit: number;
  offset: number;
}
