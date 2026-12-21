/** Спільні пропси кроку майстра: перехід уперед і назад робить BookingWizard (крок — у URL). */
export type StepProps = {
  onNext: () => void;
  onBack?: () => void;
};
