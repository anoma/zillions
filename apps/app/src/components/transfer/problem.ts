/** A submit-time problem, shown by the field it's about. */
export type Problem<Field extends string = "amount"> = {
  field: Field | "form";
  message: string;
};
