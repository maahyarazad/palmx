import "./ServiceCard.css";
import { GiCheckMark } from "react-icons/gi";
import { forwardRef, useEffect, useRef, useState } from "react";

const ServiceCard = forwardRef(
  (
    {
      href,
      imageSrc,
      imageAlt,
      title,
      description,
      services,
      linkText,
      showServicesList = true,
      clickable = false,
      hoverEffect = false,
      fixHeight = false,
      className = "",
    },
    ref
  ) => {
    const hoverClass = hoverEffect ? "iot-card--hover" : "";
    const scrollIntoForm = () => {
      const el = document.getElementsByClassName("request-form-section");
      if (el !== null && el.length > 0) {
        el[0].scrollIntoView({
          behavior: "smooth",
          block: "end",
          inline: "nearest",
        });
      }
    };

    return (
      <div ref={ref} className={`cart-container ${className}`}>
        {clickable ? (
          <a
            onClick={scrollIntoForm}
            className={`iot-card ${hoverClass} ${
              fixHeight ? "fix-height" : ""
            }`}
          >
            <div className="iot-card__image">
              <img src={imageSrc} alt={imageAlt} width={60} height={60} />
            </div>

            <h4 className={`iot-card__title}`}>{title}</h4>

            <div className="iot-card__text">
              <p>{description}</p>
              {showServicesList && services?.length > 0 && (
                <ul className="iot-card__list">
                  {services.map((service, index) => (
                    <li key={index}>{service}</li>
                  ))}
                </ul>
              )}
            </div>
            <a onClick={() => {}} className="iot-card__link">
              {linkText}
              <span>→</span>
            </a>
          </a>
        ) : (
          <div
            className={`iot-card ${hoverClass} ${
              fixHeight ? "fix-height" : ""
            }`}
          >
            <div className="iot-card__image">
              <img src={imageSrc} alt={imageAlt} width={80} height={80} />
            </div>
            <h4 className="iot-card__title">{title}</h4>
            <div className="iot-card__text">
              <p>{description}</p>
              {showServicesList && services?.length > 0 && (
                <ul className="iot-card__list">
                  {services.map((service, index) => (
                    <div className="d-block flex-grow-1" key={index}>
                      <li className="align-items-center d-flex">
                        <GiCheckMark className="check-icon me-2" /> {service}
                      </li>
                    </div>
                  ))}
                </ul>
              )}
            </div>
            {!linkText?.trim() ? (
              <></>
            ) : (
              <a onClick={scrollIntoForm} className="iot-card__link">
                {linkText}
                <span>→</span>
              </a>
            )}
          </div>
        )}
      </div>
    );
  }
);

export default ServiceCard;
