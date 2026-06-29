export interface OpenTimeRules {
  startDay: number;  // 1=Mon, 2=Tue...7=Sun (converted from getDay)
  endDay: number;
  startHour: number;
  endHour: number;
}
