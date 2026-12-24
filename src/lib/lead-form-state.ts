export type LeadFormState = {
  message?: string;
  fieldErrors?: Record<string, string>;
};

export const emptyLeadFormState: LeadFormState = {};
