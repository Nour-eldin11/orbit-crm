export type LiveCustomer={id:string;customer_id:string;workspace_id:string;account_user_id:string|null;name:string;company:string;email:string;phone:string;status:'Active'|'Prospect'|'Inactive';industry:string;created_at:string};
export type LiveDeal={id:string;workspace_id:string;customer_id:string;name:string;value:number;currency:string;stage:'Lead'|'Contacted'|'Proposal'|'Negotiation'|'Won'|'Lost';close_date:string|null;created_at:string};
export type LiveTask={id:string;workspace_id:string;customer_id:string|null;title:string;priority:'Low'|'Medium'|'High';status:'To do'|'In progress'|'Completed';due_date:string|null;created_at:string};
export type LiveActivity={id:string;workspace_id:string;customer_id:string;title:string;detail:string;created_at:string};
export type LiveNote={id:string;workspace_id:string;customer_id:string;body:string;created_at:string};
export type LiveChange={id:string;customer_id:string;field:'email'|'phone';old_value:string;new_value:string;changed_by_email:string;changed_at:string;email_status:string};
export type LiveNotification={id:string;customer_id:string;title:string;body:string;created_at:string;read_at:string|null};
export type LiveSnapshot={workspace:{id:string;name:string;role:string};customers:LiveCustomer[];deals:LiveDeal[];tasks:LiveTask[];activities:LiveActivity[];notes:LiveNote[];changes:LiveChange[];subscription:{plan:'Starter'|'Pro'|'Business';status:string}|null};
