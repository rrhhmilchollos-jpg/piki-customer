import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export function BasketRestaurantChangeDialog({ previousRestaurant, nextRestaurant, productName, onCancel, onConfirm }: {
  previousRestaurant: string;
  nextRestaurant: string;
  productName: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open onOpenChange={open => { if (!open) onCancel(); }}>
      <AlertDialogContent className="z-[90] bg-[#FFFDF5]">
        <AlertDialogHeader>
          <AlertDialogTitle>¿Cambiar de restaurante?</AlertDialogTitle>
          <AlertDialogDescription>
            Tu cesta contiene productos de {previousRestaurant}. Solo puedes pedir a un restaurante por cesta.
            Si continúas, se eliminarán esos productos y empezarás una nueva cesta de {nextRestaurant} con {productName}.
            Cancelar conserva tu cesta actual. No se enviará ningún pedido ni se iniciará un pago.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>Cancelar y conservar cesta</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Reemplazar cesta</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
