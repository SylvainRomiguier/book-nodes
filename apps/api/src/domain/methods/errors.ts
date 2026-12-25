import { DomainError } from "../errors.js";

/** A step answer failed the step's input contract. */
export class StepValidationError extends DomainError {
  readonly stepKey: string;
  readonly issues: string[];

  constructor(stepKey: string, issues: string[]) {
    super(`Step ${stepKey}: ${issues.join("; ")}`);
    this.name = "StepValidationError";
    this.stepKey = stepKey;
    this.issues = issues;
  }
}
