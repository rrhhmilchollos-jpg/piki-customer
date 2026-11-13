# Estado de producción: propietario y catálogo

## Propietario de esta aplicación

La aplicación admite `OWNER_EMAIL` como configuración de producción. Cuando el email verificado de una sesión OAuth coincide con `OWNER_EMAIL`, la cuenta se sincroniza como `admin`. El login por email también eleva una cuenta existente a `admin` después de validar correctamente la contraseña. `OWNER_OPEN_ID` se mantiene como compatibilidad.

En esta base de código el rol administrativo existente es `admin`; no existe un rol separado llamado `owner` o `superadmin`. El rol `admin` habilita las zonas administrativas, partners, operaciones, riders, fleets, soporte y gestión de usuarios que expone este backend.

Para producción debe configurarse, fuera del repositorio:

```text
OWNER_EMAIL=rrhh.milchollos@gmail.com
```

No se guardan contraseñas ni tokens en el repositorio.

## Kazoku Algemesí

La aplicación cliente tiene la ruta y el teaser preparados, pero el catálogo público canónico consultado en producción no devuelve actualmente ningún registro de Kazoku ni de Algemesí. Los pedidos solo se habilitan cuando el backend canónico publica la ficha real, una carta no vacía y señales operativas orderable. No se ha añadido una carta local ni un bypass de checkout.

## Límite de alcance

Este repositorio controla la aplicación customer y su API local. No contiene ni autoriza cambios de propietario en repositorios o backends separados de Partners, Riders, Fleets o Support, ni proporciona un endpoint público para escribir el catálogo canónico. Esos cambios requieren acceso administrativo a cada servicio o al backend central.
