export interface Operator {
  id: number;
  operator_code: string;
  name: string;
  role: string;
}

export interface OperatorDirectory {
  default: Operator;
  operators: Operator[];
}
